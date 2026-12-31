import { beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  responseQueues: new Map(),
  callLog: {
    insert: [],
    update: [],
    delete: [],
  },
  fromMock: vi.fn(),
}));

function enqueueResponse(key, response) {
  const queue = hoisted.responseQueues.get(key) || [];
  queue.push(response);
  hoisted.responseQueues.set(key, queue);
}

function dequeueResponse(key) {
  const queue = hoisted.responseQueues.get(key) || [];
  if (queue.length === 0) {
    return { data: null, error: null, count: null };
  }

  return queue.shift();
}

class QueryBuilder {
  constructor(table) {
    this.table = table;
    this.mode = "select";
    this.selectOptions = null;
    this.hasOrder = false;
    this.hasLimit = false;
    this.selectedColumns = null;
  }

  select(columns, options) {
    this.selectedColumns = columns;
    this.selectOptions = options || null;
    if (this.mode !== "insert" && this.mode !== "delete") {
      this.mode = "select";
    }
    return this;
  }

  eq() {
    return this;
  }

  is() {
    return this;
  }

  order() {
    this.hasOrder = true;
    return this;
  }

  limit() {
    this.hasLimit = true;
    return this;
  }

  maybeSingle() {
    return Promise.resolve(this.execute("maybeSingle"));
  }

  single() {
    return Promise.resolve(this.execute("single"));
  }

  insert(payload) {
    this.mode = "insert";
    hoisted.callLog.insert.push({ table: this.table, payload });
    return this;
  }

  update(payload) {
    this.mode = "update";
    hoisted.callLog.update.push({ table: this.table, payload });
    return this;
  }

  delete() {
    this.mode = "delete";
    hoisted.callLog.delete.push({ table: this.table });
    return this;
  }

  execute(terminal) {
    const key = this.getQueueKey(terminal);
    return dequeueResponse(key);
  }

  getQueueKey(terminal) {
    if (this.table === "players") {
      if (this.mode === "select" && terminal === "single") {
        return "players.select.single";
      }
      if (this.mode === "select" && terminal === "maybeSingle") {
        return "players.select.maybeSingle";
      }
      if (this.mode === "insert" && terminal === "single") {
        return "players.insert.single";
      }
      if (this.mode === "update") {
        return "players.update.eq";
      }
    }

    if (this.table === "game_registrations") {
      if (this.mode === "insert") {
        return "game_registrations.insert.await";
      }
      if (this.mode === "delete" && this.selectedColumns) {
        return "game_registrations.delete.select.await";
      }
      if (this.mode === "select" && terminal === "maybeSingle") {
        if (this.hasOrder || this.hasLimit) {
          return "game_registrations.waitlist.maybeSingle";
        }
        return "game_registrations.select.maybeSingle";
      }
      if (this.mode === "select" && this.selectOptions?.head) {
        return "game_registrations.count.await";
      }
      if (this.mode === "update") {
        return "game_registrations.update.eq";
      }
    }

    return `${this.table}.${this.mode}.${terminal}`;
  }

  then(resolve, reject) {
    return Promise.resolve(this.execute("await")).then(resolve, reject);
  }
}

vi.mock("../lib/supabase", () => ({
  supabase: {
    from: hoisted.fromMock,
  },
}));

import {
  autoMigrateGuests,
  getCurrentGameIdForDay,
  getGameContext,
  getGames,
  getPlayerByWhatsapp,
  getPlayerStats,
  isPlayerRegistered,
  joinGame,
  leaveGame,
  promoteFromWaitlist,
  publishMatchStatistics,
  registerPlayer,
  removeGuest,
  updatePlayerInjuryLeave,
  updatePlayerStatus,
} from "../services/supabaseService.js";

describe("supabaseService", () => {
  beforeEach(() => {
    hoisted.responseQueues.clear();
    hoisted.callLog.insert = [];
    hoisted.callLog.update = [];
    hoisted.callLog.delete = [];
    hoisted.fromMock.mockReset();
    hoisted.fromMock.mockImplementation((table) => new QueryBuilder(table));
  });

  describe("consultas de estatísticas por tela", () => {
    it("busca apenas três consultas para os números do perfil", async () => {
      enqueueResponse("game_presences.select.await", { data: [{ present: false }], error: null });
      enqueueResponse("game_registrations.select.await", { data: [{ game_id: "past", left_at: "2020-01-01" }], error: null });
      enqueueResponse("game_registrations.select.await", { data: [{ id: "guest" }], error: null });
      const result = await getPlayerStats("p1", { mode: "summary" });
      expect(result).toMatchObject({ totalGames: 1, totalAbsences: 1, totalGuests: 1 });
      expect(hoisted.fromMock.mock.calls.map(([table]) => table)).toEqual([
        "game_presences", "game_registrations", "game_registrations",
      ]);
    });

    it("a sequência da home dispensa as consultas de convidados e badges", async () => {
      enqueueResponse("game_presences.select.await", { data: [], error: null });
      enqueueResponse("game_registrations.select.await", { data: [{ game_id: "past", game: { day: "sunday" } }], error: null });
      enqueueResponse("games.select.await", { data: [{ id: "past", date: "2020-01-05" }], error: null });
      expect(await getPlayerStats("p1", { mode: "streak" })).toMatchObject({ currentStreak: 1 });
      expect(hoisted.fromMock.mock.calls.map(([table]) => table)).toEqual([
        "game_presences", "game_registrations", "games",
      ]);
    });
  });

  describe("getGames", () => {
    it("resolve o domingo atual usando uma unica consulta", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-10-17T12:00:00Z"));

      enqueueResponse("games.select.await", {
        data: [
          {
            id: "sunday-2026-10-18",
            day: "sunday",
            date: "2026-10-18",
            time: "09:00",
            status: "active",
          },
          {
            id: "other-2026-10-20",
            day: "other",
            date: "2026-10-20",
            time: "20:00",
            status: "active",
          },
        ],
        error: null,
      });

      const games = await getGames();

      expect(hoisted.fromMock).toHaveBeenCalledTimes(1);
      expect(games.map((game) => game.id)).toEqual([
        "sunday-2026-10-18",
        "other-2026-10-20",
      ]);

      vi.useRealTimers();
    });

    it("propaga a falha somente quando solicitado", async () => {
      const databaseError = { message: "Falha de conexao" };
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      enqueueResponse("games.select.await", {
        data: null,
        error: databaseError,
      });
      enqueueResponse("games.select.await", {
        data: null,
        error: databaseError,
      });

      await expect(getGames()).resolves.toEqual([]);
      await expect(getGames({ throwOnError: true })).rejects.toBe(
        databaseError,
      );

      consoleSpy.mockRestore();
    });
  });

  describe("getGameContext", () => {
    it("reutiliza o jogo canonico e carrega apenas o equivalente ausente", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-10-17T12:00:00Z"));

      enqueueResponse("games.select.maybeSingle", {
        data: {
          id: "sunday-2026-10-18",
          day: "sunday",
          date: "2026-10-18",
        },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: "sunday-2026-10-18",
            day: "sunday",
            date: "2026-10-18",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: {
          id: "sunday-2026-10-18",
          day: "sunday",
          date: "2026-10-18",
          time: "09:00",
          status: "active",
        },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          { id: "sunday-2026-10-18" },
          { id: "legacy-sunday" },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: {
          id: "legacy-sunday",
          day: "sunday",
          date: "2026-10-18",
          time: "09:00",
          status: "active",
        },
        error: null,
      });

      const context = await getGameContext("sunday-2026-10-18");

      expect(hoisted.fromMock).toHaveBeenCalledTimes(5);
      expect(context.canonicalGameId).toBe("sunday-2026-10-18");
      expect(context.equivalentGameIds).toEqual([
        "sunday-2026-10-18",
        "legacy-sunday",
      ]);
      expect(context.gamesById.get("sunday-2026-10-18")?.id).toBe(
        "sunday-2026-10-18",
      );
      expect(context.gamesById.get("legacy-sunday")?.id).toBe(
        "legacy-sunday",
      );

      vi.useRealTimers();
    });
  });

  describe("getPlayerByWhatsapp", () => {
    it("retorna o jogador quando WhatsApp existe no banco", async () => {
      enqueueResponse("players.select.single", {
        data: { id: "p1", name: "Lenon", whatsapp: "27999999999" },
        error: null,
      });

      const player = await getPlayerByWhatsapp("27999999999");

      expect(player).toEqual({
        id: "p1",
        name: "Lenon",
        whatsapp: "27999999999",
      });
    });

    it("retorna null quando WhatsApp nao existe", async () => {
      enqueueResponse("players.select.single", {
        data: null,
        error: { message: "not found" },
      });

      const player = await getPlayerByWhatsapp("27900000000");

      expect(player).toBeNull();
    });
  });

  describe("registerPlayer", () => {
    it("insere jogador e retorna success true", async () => {
      enqueueResponse("players.insert.single", {
        data: { id: "p2", name: "Joao" },
        error: null,
      });

      const result = await registerPlayer({
        name: "Joao",
        nickname: "J",
        whatsapp: "27998887777",
        gender: "M",
      });

      expect(result).toEqual({
        success: true,
        player: { id: "p2", name: "Joao" },
      });
      expect(hoisted.callLog.insert[0]).toEqual({
        table: "players",
        payload: {
          name: "Joao",
          nickname: "J",
          whatsapp: "27998887777",
          gender: "M",
          type: "member",
          status: "pending",
          accepted_rules: true,
          rules_accepted_version: "2026-12-31",
        },
      });
    });

    it("retorna success false com error quando insert falha", async () => {
      enqueueResponse("players.insert.single", {
        data: null,
        error: { message: "insert failed" },
      });

      const result = await registerPlayer({
        name: "Erro",
        nickname: null,
        whatsapp: "27990000000",
        gender: "F",
      });

      expect(result).toEqual({
        success: false,
        error: "insert failed",
      });
    });
  });

  describe("getCurrentGameIdForDay", () => {
    it("prioriza id no formato novo quando ha jogos do mesmo dia e data", async () => {
      enqueueResponse("games.select.await", {
        data: [
          {
            id: "legacy-sun-1",
            day: "sunday",
            date: "2026-06-07",
            time: "09:00",
            status: "active",
          },
          {
            id: "sunday-2026-06-07",
            day: "sunday",
            date: "2026-06-07",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });

      const gameId = await getCurrentGameIdForDay(
        "sunday",
        new Date("2026-06-01T12:00:00"),
      );

      expect(gameId).toBe("sunday-2026-06-07");
    });

    it("ignora jogo cancelado ao resolver jogo atual", async () => {
      enqueueResponse("games.select.await", {
        data: [
          {
            id: "sunday-2026-06-14",
            day: "sunday",
            date: "2026-06-14",
            time: "09:00",
            status: "cancelled",
          },
          {
            id: "legacy-sun-active",
            day: "sunday",
            date: "2026-06-14",
            time: "09:30",
            status: "active",
          },
        ],
        error: null,
      });

      const gameId = await getCurrentGameIdForDay(
        "sunday",
        new Date("2026-06-10T12:00:00"),
      );

      expect(gameId).toBe("legacy-sun-active");
    });
  });

  describe("autoMigrateGuests", () => {
    function enqueueAutoMigrateSundayBase(
      registrations,
      gameId = "sunday-2026-06-14",
    ) {
      enqueueResponse("games.select.maybeSingle", {
        data: { id: gameId, day: "sunday", date: "2026-06-14" },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: gameId,
            day: "sunday",
            date: "2026-06-14",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: gameId, day: "sunday", date: "2026-06-14" },
        error: null,
      });

      enqueueResponse("games.select.maybeSingle", {
        data: { id: gameId, day: "sunday", date: "2026-06-14" },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: gameId,
            day: "sunday",
            date: "2026-06-14",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.maybeSingle", {
        data: null,
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: gameId, day: "sunday", date: "2026-06-14" },
        error: null,
      });

      enqueueResponse("game_registrations.select.await", {
        data: registrations,
        error: null,
      });
    }

    it("convidado entra na espera sem perder o horario original", async () => {
      enqueueAutoMigrateSundayBase([
        {
          id: "m1",
          game_id: "sunday-2026-06-14",
          slot: "main",
          registered_at: "2026-06-13T08:00:00.000Z",
        },
        {
          id: "g1",
          game_id: "sunday-2026-06-14",
          slot: "guests",
          guest_approval_status: "approved",
          registered_at: "2026-06-13T09:00:00.000Z",
        },
      ]);

      enqueueResponse("game_registrations.update.eq", { error: null });

      const migrated = await autoMigrateGuests("sunday-2026-06-14", {
        now: new Date("2026-06-14T10:00:00"),
      });

      expect(migrated).toBe(true);
      expect(hoisted.callLog.update[0]).toEqual({
        table: "game_registrations",
        payload: {
          slot: "waitlist",
          slot_entered_at: expect.any(String),
        },
      });
      expect(hoisted.callLog.update[0].payload).not.toHaveProperty(
        "registered_at",
      );
    });

    it("convidado em guests sem vaga na main migra para waitlist", async () => {
      enqueueAutoMigrateSundayBase([
        ...new Array(21).fill(null).map((_, index) => ({
          id: `m${index + 1}`,
          game_id: "sunday-2026-06-14",
          slot: "main",
          registered_at: "2026-06-13T08:00:00.000Z",
        })),
        {
          id: "g1",
          game_id: "sunday-2026-06-14",
          slot: "guests",
          guest_approval_status: "approved",
          registered_at: "2026-06-13T09:00:00.000Z",
        },
      ]);
      enqueueResponse("game_registrations.update.eq", { error: null });

      const migrated = await autoMigrateGuests("sunday-2026-06-14", {
        now: new Date("2026-06-14T10:00:00"),
      });

      expect(migrated).toBe(true);
      expect(hoisted.callLog.update[0]?.table).toBe("game_registrations");
      expect(hoisted.callLog.update[0]?.payload?.slot).toBe("waitlist");
      expect(hoisted.callLog.update[0]?.payload).not.toHaveProperty(
        "registered_at",
      );
    });

    it("não migra convidados antes de domingo às 6h", async () => {
      enqueueResponse("games.select.maybeSingle", {
        data: { id: "sunday-2026-06-14", day: "sunday", date: "2026-06-14" },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: "sunday-2026-06-14",
            day: "sunday",
            date: "2026-06-14",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: "sunday-2026-06-14", day: "sunday", date: "2026-06-14" },
        error: null,
      });

      const migrated = await autoMigrateGuests("sunday-2026-06-14", {
        now: new Date("2026-06-12T23:59:59"),
      });

      expect(migrated).toBe(false);
      expect(hoisted.callLog.update).toHaveLength(0);
    });
  });

  describe("joinGame", () => {
    function enqueueSundayJoinContext(gameId = "sunday-2026-06-14") {
      enqueueResponse("games.select.maybeSingle", {
        data: { id: gameId, day: "sunday", date: "2026-06-14" },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: gameId,
            day: "sunday",
            date: "2026-06-14",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: gameId, day: "sunday", date: "2026-06-14" },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: gameId,
            day: "sunday",
            date: "2026-06-14",
            time: "09:00",
            status: "active",
          },
        ],
        error: null,
      });
    }

    function enqueueExtraGameJoinContext(gameId = "other-2026-06-10") {
      enqueueResponse("games.select.maybeSingle", {
        data: {
          id: gameId,
          day: "other",
          date: "2026-06-10",
        },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: gameId,
            day: "other",
            date: "2026-06-10",
            time: "19:30",
            status: "active",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: {
          id: gameId,
          day: "other",
          date: "2026-06-10",
        },
        error: null,
      });
      enqueueResponse("games.select.await", {
        data: [
          {
            id: gameId,
            day: "other",
            date: "2026-06-10",
            time: "19:30",
            status: "active",
          },
        ],
        error: null,
      });
    }

    function enqueueActiveInviter(playerId = "p1") {
      enqueueResponse("players.select.maybeSingle", {
        data: {
          id: playerId,
          status: "active",
          type: "member",
        },
        error: null,
      });
    }

    it("insere registro com slot correto e retorna true em sucesso", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "active" },
        error: null,
      });
      enqueueResponse("game_registrations.insert.await", {
        error: null,
      });

      const success = await joinGame("g1", "p1", "main", null, null);

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]).toEqual({
        table: "game_registrations",
        payload: {
          game_id: "g1",
          player_id: "p1",
          guest_name: null,
          guest_id: null,
          invited_by: null,
          slot: "main",
        },
      });
    });

    it("retorna false em erro", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "active" },
        error: null,
      });

      enqueueResponse("game_registrations.insert.await", {
        error: { message: "fail" },
      });

      const success = await joinGame(
        "g1",
        null,
        "guests",
        "Convidado",
        "p1",
      );

      expect(success).toBe(false);
    });

    it("forca waitlist quando jogador esta penalizado", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "penalized" },
        error: null,
      });
      enqueueResponse("game_registrations.insert.await", {
        error: null,
      });

      const success = await joinGame("g1", "p1", "main", null, null);

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]).toEqual({
        table: "game_registrations",
        payload: {
          game_id: "g1",
          player_id: "p1",
          guest_name: null,
          guest_id: null,
          invited_by: null,
          slot: "waitlist",
        },
      });
    });

    it.each(["blocked", "inactive", "suspended"])(
      "nao insere quando o jogador está com status %s",
      async (status) => {
        enqueueResponse("players.select.maybeSingle", {
          data: { id: "p1", status },
          error: null,
        });

        const success = await joinGame(
          "g1",
          "p1",
          "main",
          null,
          null,
        );

        expect(success).toBe(false);
        expect(hoisted.callLog.insert).toHaveLength(0);
      },
    );

    it("não permite que suspenso inscreva um convidado", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "suspended" },
        error: null,
      });

      const success = await joinGame(
        "g1",
        null,
        "guests",
        "Convidado",
        "p1",
      );

      expect(success).toBe(false);
      expect(hoisted.callLog.insert).toHaveLength(0);
    });

    it("domingo na quinta/sexta coloca membro na main quando ha vaga", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-04T12:00:00"));

      enqueueSundayJoinContext();
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "active", type: "member" },
        error: null,
      });
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame("sunday-2026-06-14", "p1", "guests");

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("main");
      vi.useRealTimers();
    });

    it("domingo na quinta/sexta coloca convidado em guests", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-05T12:00:00"));

      enqueueSundayJoinContext();
      enqueueActiveInviter();
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame(
        "sunday-2026-06-14",
        null,
        "main",
        "Convidado",
        "p1",
        "g-1",
      );

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("guests");
      vi.useRealTimers();
    });

    it("domingo no sábado mantém convidado pendente mesmo com vaga", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-13T12:00:00Z"));

      enqueueSundayJoinContext();
      enqueueActiveInviter();
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame(
        "sunday-2026-06-14",
        null,
        "guests",
        "Convidado",
        "p1",
        "g-1",
      );

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("guests");
      vi.useRealTimers();
    });

    it("domingo no sábado mantém convidado pendente com lista cheia", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-13T12:00:00Z"));

      enqueueSundayJoinContext();
      enqueueActiveInviter();
      enqueueResponse("game_registrations.select.await", {
        data: new Array(21).fill(null).map((_, index) => ({
          id: `m${index + 1}`,
          game_id: "sunday-2026-06-14",
          slot: "main",
          registered_at: `2026-06-12T20:${String(index).padStart(2, "0")}:00.000Z`,
        })),
        error: null,
      });
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame(
        "sunday-2026-06-14",
        null,
        "guests",
        "Convidado",
        "p1",
        "g-1",
      );

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("guests");
      vi.useRealTimers();
    });

    it("jogo extraordinário também exige aprovação para convidado", async () => {
      enqueueExtraGameJoinContext();
      enqueueActiveInviter();
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame(
        "other-2026-06-10",
        null,
        "guests",
        "Convidado",
        "p1",
        "g-1",
      );

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("guests");
    });

    it("jogo extraordinário mantém convidado pendente com lista cheia", async () => {
      enqueueExtraGameJoinContext();
      enqueueActiveInviter();
      enqueueResponse("game_registrations.select.await", {
        data: new Array(21).fill(null).map((_, index) => ({
          id: `m${index + 1}`,
          game_id: "other-2026-06-10",
          slot: "main",
          registered_at: "2026-06-08T20:00:00.000Z",
        })),
        error: null,
      });
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame(
        "other-2026-06-10",
        null,
        "guests",
        "Convidado",
        "p1",
        "g-1",
      );

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("guests");
    });

    it("convidado com cadastro penalizado também precisa de aprovação", async () => {
      enqueueExtraGameJoinContext();
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "g-player", status: "penalized", type: "guest" },
        error: null,
      });
      enqueueResponse("game_registrations.insert.await", { error: null });

      const success = await joinGame(
        "other-2026-06-10",
        "g-player",
        "main",
        null,
        null,
      );

      expect(success).toBe(true);
      expect(hoisted.callLog.insert[0]?.payload?.slot).toBe("guests");
    });
  });

  describe("leaveGame", () => {
    it("marca left_at no registro do jogador e retorna true", async () => {
      enqueueResponse("game_registrations.select.await", {
        data: [{ id: "r1", slot: "main" }],
        error: null,
      });
      enqueueResponse("game_registrations.update.eq", {
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: "g1", day: "friendly", date: "2026-06-10" },
        error: null,
      });
      enqueueResponse("game_registrations.select.await", {
        data: new Array(21).fill(null).map((_, index) => ({
          id: `m${index + 1}`,
          slot: "main",
          registered_at: "2026-06-01T20:00:00.000Z",
        })),
        error: null,
      });

      const success = await leaveGame("g1", "p1");

      expect(success).toBe(true);
      expect(hoisted.callLog.update[0]).toEqual({
        table: "game_registrations",
        payload: {
          left_at: expect.any(String),
        },
      });
    });
  });

  describe("isPlayerRegistered", () => {
    it("retorna true quando jogador esta na lista", async () => {
      enqueueResponse("game_registrations.select.maybeSingle", {
        data: { id: "r1" },
        error: null,
      });

      const registered = await isPlayerRegistered("g1", "p1");

      expect(registered).toBe(true);
    });

    it("retorna false quando jogador nao esta na lista", async () => {
      enqueueResponse("game_registrations.select.maybeSingle", {
        data: null,
        error: null,
      });

      const registered = await isPlayerRegistered("g1", "p1");

      expect(registered).toBe(false);
    });
  });

  describe("promoteFromWaitlist", () => {
    it("retorna true quando promove alguem", async () => {
      enqueueResponse("games.select.single", {
        data: { id: "g1", day: "friendly", date: "2026-06-10" },
        error: null,
      });
      enqueueResponse("game_registrations.select.await", {
        data: [
          {
            id: "w1",
            player_id: "member-w1",
            player: { type: "member", status: "active" },
            slot: "waitlist",
            registered_at: "2026-06-01T20:00:00.000Z",
          },
        ],
        error: null,
      });
      enqueueResponse("game_registrations.update.eq", {
        error: null,
      });

      const promoted = await promoteFromWaitlist("g1");

      expect(promoted).toBe(true);
      expect(hoisted.callLog.update[0]).toEqual({
        table: "game_registrations",
        payload: {
          slot: "main",
          slot_entered_at: expect.any(String),
        },
      });
    });

    it("promove o primeiro nao penalizado da waitlist, pulando penalizados na frente", async () => {
      enqueueResponse("games.select.single", {
        data: { id: "g1", day: "friendly", date: "2026-06-10" },
        error: null,
      });
      enqueueResponse("game_registrations.select.await", {
        data: [
          {
            id: "w1",
            slot: "waitlist",
            player_id: "p-pen",
            player: { id: "p-pen", status: "penalized" },
            registered_at: "2026-06-01T20:00:00.000Z",
          },
          {
            id: "w2",
            slot: "waitlist",
            player_id: "p-ok",
            player: { id: "p-ok", status: "active" },
            registered_at: "2026-06-01T20:01:00.000Z",
          },
        ],
        error: null,
      });
      enqueueResponse("game_registrations.update.eq", {
        error: null,
      });

      const promoted = await promoteFromWaitlist("g1");

      expect(promoted).toBe(true);
      expect(hoisted.callLog.update[0]).toEqual({
        table: "game_registrations",
        payload: {
          slot: "main",
          slot_entered_at: expect.any(String),
        },
      });
    });

    it("retorna false quando waitlist esta vazia", async () => {
      enqueueResponse("games.select.single", {
        data: { id: "g1", day: "friendly", date: "2026-06-10" },
        error: null,
      });
      enqueueResponse("game_registrations.select.await", {
        data: [],
        error: null,
      });

      const promoted = await promoteFromWaitlist("g1");

      expect(promoted).toBe(false);
    });
  });

  describe("removeGuest", () => {
    it("promove da waitlist quando remove convidado da lista principal", async () => {
      enqueueResponse("game_registrations.delete.select.await", {
        data: [{ id: "r1", game_id: "g1", slot: "main" }],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: "g1", day: "friendly", date: "2026-06-10" },
        error: null,
      });
      enqueueResponse("game_registrations.select.await", {
        data: [
          ...new Array(20).fill(null).map((_, index) => ({
            id: `m${index + 1}`,
            slot: "main",
            registered_at: "2026-06-01T20:00:00.000Z",
          })),
          {
            id: "w1",
            player_id: "member-w1",
            player: { type: "member", status: "active" },
            slot: "waitlist",
            registered_at: "2026-06-01T20:10:00.000Z",
          },
        ],
        error: null,
      });
      enqueueResponse("games.select.single", {
        data: { id: "g1", day: "friendly", date: "2026-06-10" },
        error: null,
      });
      enqueueResponse("game_registrations.select.await", {
        data: [
          {
            id: "w1",
            player_id: "member-w1",
            player: { type: "member", status: "active" },
            slot: "waitlist",
            registered_at: "2026-06-01T20:10:00.000Z",
          },
        ],
        error: null,
      });
      enqueueResponse("game_registrations.update.eq", {
        error: null,
      });

      enqueueResponse("game_registrations.select.await", {
        data: [{ id: "w1", player_id: "member-w1", player: { type: "member", status: "active" }, slot: "waitlist", registered_at: "2026-06-01T20:10:00.000Z" }], error: null,
      });

      const success = await removeGuest("r1");

      expect(success).toBe(true);
      expect(hoisted.callLog.update[0]).toEqual({
        table: "game_registrations",
        payload: {
          slot: "main",
          slot_entered_at: expect.any(String),
        },
      });
    });
  });

  describe("updatePlayerStatus", () => {
    it("atualiza status do jogador e retorna success true", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "active" },
        error: null,
      });

      enqueueResponse("players.update.eq", {
        error: null,
      });

      const result = await updatePlayerStatus("p1", "inactive");

      expect(result).toEqual({ success: true });
      expect(hoisted.callLog.update[0]).toEqual({
        table: "players",
        payload: {
          status: "inactive",
          priority_penalty_week: null,
          suspension_week: null,
        },
      });
    });

    it("retorna erro quando tenta desbloquear sem ser super admin", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "blocked" },
        error: null,
      });

      const result = await updatePlayerStatus("p1", "active", {
        whatsapp: "27999519575",
      });

      expect(result).toEqual({
        success: false,
        error: "Apenas super admins podem desbloquear jogadores.",
      });
      expect(hoisted.callLog.update).toHaveLength(0);
    });

    it("permite desbloquear quando for super admin", async () => {
      enqueueResponse("players.select.maybeSingle", {
        data: { id: "p1", status: "blocked" },
        error: null,
      });
      enqueueResponse("players.update.eq", {
        error: null,
      });

      const result = await updatePlayerStatus("p1", "active", {
        whatsapp: "27997343401",
      });

      expect(result).toEqual({ success: true });
      expect(hoisted.callLog.update[0]).toEqual({
        table: "players",
        payload: {
          status: "active",
          priority_penalty_week: null,
          suspension_week: null,
        },
      });
    });
  });

  describe("updatePlayerInjuryLeave", () => {
    it("atualiza on_injury_leave com sucesso", async () => {
      enqueueResponse("players.update.eq", {
        error: null,
      });

      const result = await updatePlayerInjuryLeave("p1", true);

      expect(result).toEqual({ success: true });
      expect(hoisted.callLog.update[0]).toEqual({
        table: "players",
        payload: { on_injury_leave: true },
      });
    });
  });

  describe("publishMatchStatistics", () => {
    it("concede somente as badges conquistadas antes de publicar", async () => {
      enqueueResponse("game_player_stats.select.await", {
        data: [
          {
            id: "stat-1",
            game_id: "game-1",
            player_id: "player-1",
            guest_id: null,
            attack_points: 5,
            aces: 0,
            block_points: 0,
            defenses: 0,
            assists: 0,
            player: {
              id: "player-1",
              name: "Atacante",
              nickname: null,
              gender: "M",
            },
            guest: null,
          },
        ],
        error: null,
      });
      enqueueResponse("players.update.eq", { error: null });
      enqueueResponse("games.update.eq", { error: null });

      const result = await publishMatchStatistics("game-1", "admin-1");

      expect(result).toEqual({ success: true });
      expect(hoisted.callLog.update[0]).toEqual({
        table: "players",
        payload: {
          badge_mvp: true,
          badge_super_spike: true,
        },
      });
      expect(hoisted.callLog.update[1]).toMatchObject({
        table: "games",
        payload: {
          statistics_published_by: "admin-1",
        },
      });
    });
  });

});
