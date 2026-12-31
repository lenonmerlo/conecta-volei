import { beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  db: {
    games: [],
    players: [],
    guests: [],
    game_registrations: [],
    audit_log: [],
  },
  idCounter: 1,
}));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function resetDb() {
  hoisted.db = {
    games: [],
    players: [],
    guests: [],
    game_registrations: [],
    audit_log: [],
  };
  hoisted.idCounter = 1;
}

function getNested(row, path) {
  return path
    .split(".")
    .reduce((acc, key) => (acc ? acc[key] : undefined), row);
}

function toIsoNow() {
  return new Date().toISOString();
}

class QueryBuilder {
  constructor(table) {
    this.table = table;
    this.mode = "select";
    this.filters = [];
    this.orders = [];
    this.selectedColumns = null;
    this.selectOptions = null;
    this.payload = null;
    this.limitValue = null;
  }

  select(columns, options) {
    this.selectedColumns = columns;
    this.selectOptions = options || null;

    if (
      this.mode !== "insert" &&
      this.mode !== "update" &&
      this.mode !== "delete"
    ) {
      this.mode = "select";
    }

    return this;
  }

  eq(column, value) {
    this.filters.push({ type: "eq", column, value });
    return this;
  }

  is(column, value) {
    this.filters.push({ type: "is", column, value });
    return this;
  }

  not(column, operator, value) {
    this.filters.push({ type: "not", column, operator, value });
    return this;
  }

  order(column, options) {
    this.orders.push({ column, ascending: options?.ascending !== false });
    return this;
  }

  limit(value) {
    this.limitValue = value;
    return this;
  }

  insert(payload) {
    this.mode = "insert";
    this.payload = payload;
    return this;
  }

  update(payload) {
    this.mode = "update";
    this.payload = payload;
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  maybeSingle() {
    return Promise.resolve(this.execute("maybeSingle"));
  }

  single() {
    return Promise.resolve(this.execute("single"));
  }

  then(resolve, reject) {
    return Promise.resolve(this.execute("await")).then(resolve, reject);
  }

  execute(terminal) {
    if (this.mode === "insert") return this.executeInsert(terminal);
    if (this.mode === "update") return this.executeUpdate(terminal);
    if (this.mode === "delete") return this.executeDelete(terminal);
    return this.executeSelect(terminal);
  }

  matchesFilters(row) {
    return this.filters.every((filter) => {
      const value = getNested(row, filter.column);

      if (filter.type === "eq") {
        return value === filter.value;
      }

      if (filter.type === "is") {
        return filter.value === null
          ? value === null || value === undefined
          : value === filter.value;
      }

      if (filter.type === "not") {
        if (filter.operator === "is" && filter.value === null) {
          return value !== null && value !== undefined;
        }

        return value !== filter.value;
      }

      return true;
    });
  }

  applyOrders(rows) {
    let sorted = [...rows];

    this.orders.forEach((order) => {
      sorted = sorted.sort((a, b) => {
        const aValue = getNested(a, order.column);
        const bValue = getNested(b, order.column);
        const result = String(aValue || "").localeCompare(String(bValue || ""));
        return order.ascending ? result : -result;
      });
    });

    if (typeof this.limitValue === "number") {
      return sorted.slice(0, this.limitValue);
    }

    return sorted;
  }

  decorateRegistration(row) {
    const registration = clone(row);
    const player =
      hoisted.db.players.find((item) => item.id === registration.player_id) ||
      null;
    const inviter =
      hoisted.db.players.find((item) => item.id === registration.invited_by) ||
      null;
    const guest =
      hoisted.db.guests.find((item) => item.id === registration.guest_id) ||
      null;

    if (
      this.selectedColumns &&
      String(this.selectedColumns).includes("player:")
    ) {
      registration.player = player ? clone(player) : null;
    }

    if (
      this.selectedColumns &&
      String(this.selectedColumns).includes("inviter:")
    ) {
      registration.inviter = inviter ? clone(inviter) : null;
    }

    if (
      this.selectedColumns &&
      String(this.selectedColumns).includes("guest:")
    ) {
      registration.guest = guest ? clone(guest) : null;
    }

    return registration;
  }

  executeSelect(terminal) {
    const tableRows = hoisted.db[this.table] || [];
    const filtered = tableRows.filter((row) => this.matchesFilters(row));
    const ordered = this.applyOrders(filtered);

    let rows = clone(ordered);

    if (this.table === "game_registrations") {
      rows = rows.map((row) => this.decorateRegistration(row));
    }

    if (this.selectOptions?.head) {
      return { data: null, error: null, count: rows.length };
    }

    if (terminal === "maybeSingle") {
      return { data: rows[0] || null, error: null };
    }

    if (terminal === "single") {
      if (!rows.length) {
        return { data: null, error: { message: "not found" } };
      }

      return { data: rows[0], error: null };
    }

    return { data: rows, error: null };
  }

  executeInsert(terminal) {
    const rows = Array.isArray(this.payload) ? this.payload : [this.payload];

    const inserted = rows.map((row) => {
      const item = clone(row);

      if (!item.id) {
        item.id = `${this.table}-${hoisted.idCounter++}`;
      }

      if (this.table === "game_registrations" && !item.registered_at) {
        item.registered_at = toIsoNow();
      }

      hoisted.db[this.table].push(item);
      return clone(item);
    });

    if (terminal === "single") {
      return { data: inserted[0] || null, error: null };
    }

    return { data: inserted, error: null };
  }

  executeUpdate() {
    const tableRows = hoisted.db[this.table] || [];
    const updated = [];

    tableRows.forEach((row, index) => {
      if (!this.matchesFilters(row)) return;

      const next = { ...row, ...clone(this.payload) };
      hoisted.db[this.table][index] = next;
      updated.push(clone(next));
    });

    return { data: updated, error: null };
  }

  executeDelete() {
    const tableRows = hoisted.db[this.table] || [];
    const kept = [];
    const removed = [];

    tableRows.forEach((row) => {
      if (this.matchesFilters(row)) {
        removed.push(clone(row));
      } else {
        kept.push(row);
      }
    });

    hoisted.db[this.table] = kept;
    return { data: removed, error: null };
  }
}

vi.mock("../lib/supabase", () => ({
  supabase: {
    from: (table) => new QueryBuilder(table),
  },
}));

import {
  autoMigrateGuests,
  getGames,
  getRegistrationCountsByGame,
  joinGame,
  leaveGame,
  promoteFromWaitlist,
} from "../services/supabaseService.js";

describe("integration flows", () => {
  beforeEach(() => {
    resetDb();
    vi.useRealTimers();
  });

  it("cenario 1: Home com 2 domingos na mesma data usa contagem do ID novo", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T10:00:00Z"));

    hoisted.db.games.push(
      {
        id: "legacy-sunday",
        day: "sunday",
        date: "2026-06-21",
        time: "09:00",
        status: "active",
      },
      {
        id: "sunday-2026-06-21",
        day: "sunday",
        date: "2026-06-21",
        time: "09:00",
        status: "active",
      },
      {
        id: "other-2026-06-17",
        day: "other",
        date: "2026-06-17",
        time: "19:30",
        status: "active",
      },
    );

    hoisted.db.game_registrations.push(
      {
        id: "r1",
        game_id: "legacy-sunday",
        slot: "main",
        registered_at: "2026-06-19T20:00:00.000Z",
      },
      {
        id: "r2",
        game_id: "sunday-2026-06-21",
        slot: "main",
        registered_at: "2026-06-19T20:05:00.000Z",
      },
    );

    const games = await getGames();
    const counts = await getRegistrationCountsByGame();

    const selectedSunday = games.find((game) => game.day === "sunday");

    expect(selectedSunday?.id).toBe("sunday-2026-06-21");
    expect(counts["sunday-2026-06-21"]).toBe(2);
    expect(counts["legacy-sunday"]).toBeUndefined();

    vi.useRealTimers();
  });

  it("cenario 2: convidado no sábado fica pendente mesmo com vaga", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-20T10:00:00Z"));

    hoisted.db.games.push({
      id: "sunday-2026-06-21",
      day: "sunday",
      date: "2026-06-21",
      time: "09:00",
      status: "active",
    });

    hoisted.db.players.push({
      id: "p1",
      status: "active",
      type: "member",
    });

    hoisted.db.guests.push({
      id: "g1",
      name: "Convidado 1",
      invited_by: "p1",
    });

    const success = await joinGame(
      "sunday-2026-06-21",
      null,
      "guests",
      null,
      "p1",
      "g1",
    );

    expect(success).toBe(true);

    const inserted = hoisted.db.game_registrations.find(
      (row) => row.guest_id === "g1",
    );
    expect(inserted).toMatchObject({ slot: "guests", guest_approval_status: "pending" });

    vi.useRealTimers();
  });

  it("cenario 3: convidado no sábado fica pendente com lista cheia", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-20T10:00:00Z"));

    hoisted.db.games.push({
      id: "sunday-2026-06-21",
      day: "sunday",
      date: "2026-06-21",
      time: "09:00",
      status: "active",
    });

    hoisted.db.players.push({
      id: "p1",
      status: "active",
      type: "member",
    });

    hoisted.db.guests.push({
      id: "g2",
      name: "Convidado 2",
      invited_by: "p1",
    });

    for (let index = 0; index < 21; index += 1) {
      hoisted.db.game_registrations.push({
        id: `m-${index + 1}`,
        game_id: "sunday-2026-06-21",
        slot: "main",
        registered_at: `2026-06-19T20:${String(index).padStart(2, "0")}:00.000Z`,
      });
    }

    const success = await joinGame(
      "sunday-2026-06-21",
      null,
      "guests",
      null,
      "p1",
      "g2",
    );

    expect(success).toBe(true);

    const inserted = hoisted.db.game_registrations.find(
      (row) => row.guest_id === "g2",
    );
    expect(inserted).toMatchObject({ slot: "guests", guest_approval_status: "pending" });

    vi.useRealTimers();
  });

  it("cenario 4: saida promove espera e convidado entra na principal quando abre vaga", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-21T09:00:00Z"));

    hoisted.db.games.push({
      id: "sunday-2026-06-21",
      day: "sunday",
      date: "2026-06-21",
      time: "09:00",
      status: "active",
    });

    hoisted.db.players.push(
      { id: "p-leave", status: "active", type: "member" },
      { id: "p-wait", status: "active", type: "member" },
    );

    hoisted.db.guests.push({
      id: "g3",
      name: "Convidado 3",
      invited_by: "p-leave",
    });

    hoisted.db.game_registrations.push({
      id: "leave-main",
      game_id: "sunday-2026-06-21",
      player_id: "p-leave",
      slot: "main",
      registered_at: "2026-06-19T20:00:00.000Z",
    });

    for (let index = 0; index < 19; index += 1) {
      hoisted.db.game_registrations.push({
        id: `main-${index + 1}`,
        game_id: "sunday-2026-06-21",
        slot: "main",
        registered_at: `2026-06-19T20:${String(index).padStart(2, "0")}:00.000Z`,
      });
    }

    hoisted.db.game_registrations.push(
      {
        id: "wait-1",
        game_id: "sunday-2026-06-21",
        player_id: "p-wait",
        slot: "waitlist",
        registered_at: "2026-06-19T21:00:00.000Z",
      },
      {
        guest_approval_status: "approved",
        id: "guest-3",
        game_id: "sunday-2026-06-21",
        guest_id: "g3",
        invited_by: "p-leave",
        slot: "guests",
        registered_at: "2026-06-19T21:05:00.000Z",
      },
    );

    const success = await leaveGame("sunday-2026-06-21", "p-leave");

    expect(success).toBe(true);

    const waitlistPromoted = hoisted.db.game_registrations.find(
      (row) => row.id === "wait-1",
    );
    const guestMigrated = hoisted.db.game_registrations.find(
      (row) => row.id === "guest-3",
    );
    const leaverRegistration = hoisted.db.game_registrations.find(
      (row) => row.id === "leave-main",
    );

    expect(leaverRegistration).toBeDefined();
    expect(leaverRegistration?.left_at).toEqual(expect.any(String));
    expect(waitlistPromoted?.slot).toBe("main");
    expect(guestMigrated?.slot).toBe("main");

    vi.useRealTimers();
  });

  it("cenario 5: penalizado so sobe para a principal a partir de sabado 0h", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-19T02:59:59Z"));

    hoisted.db.games.push({
      id: "sunday-2026-09-20",
      day: "sunday",
      date: "2026-09-20",
      time: "09:00",
      status: "active",
    });

    hoisted.db.players.push({
      id: "p-pen",
      status: "penalized",
      type: "member",
    });

    const joined = await joinGame("sunday-2026-09-20", "p-pen", "main");
    expect(joined).toBe(true);

    const registrationBeforeSaturday = hoisted.db.game_registrations.find(
      (row) => row.player_id === "p-pen",
    );

    // Sexta-feira, 23:59:59 em São Paulo.
    expect(registrationBeforeSaturday?.slot).toBe("waitlist");

    vi.setSystemTime(new Date("2026-09-19T03:00:00Z"));

    // Sábado, 0h em São Paulo.
    const promoted = await promoteFromWaitlist("sunday-2026-09-20");

    expect(promoted).toBe(true);

    const registrationAfterSaturday = hoisted.db.game_registrations.find(
      (row) => row.player_id === "p-pen",
    );
    expect(registrationAfterSaturday?.slot).toBe("main");

    vi.useRealTimers();
  });

  it("cenario 6: lesao nao bloqueia entrada em jogo extraordinario", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-16T15:00:00Z"));

    hoisted.db.games.push({
      id: "other-2026-06-17",
      day: "other",
      date: "2026-06-17",
      time: "19:30",
      status: "active",
    });

    hoisted.db.players.push({
      id: "p-injury",
      status: "active",
      type: "member",
      on_injury_leave: true,
    });

    const success = await joinGame("other-2026-06-17", "p-injury", "main");

    expect(success).toBe(true);

    const inserted = hoisted.db.game_registrations.find(
      (row) => row.player_id === "p-injury",
    );
    expect(inserted?.slot).toBe("main");

    vi.useRealTimers();
  });

  it("cenario 7: membros ativos e penalizados ficam antes do convidado aprovado", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-27T09:00:00Z"));

    const gameId = "sunday-2026-09-27";
    const guestRegisteredAt = "2026-09-24T22:20:00Z";

    hoisted.db.games.push({
      id: gameId,
      day: "sunday",
      date: "2026-09-27",
      time: "09:00",
      status: "active",
    });

    hoisted.db.players.push(
      {
        id: "penalized-member",
        name: "Membro penalizado",
        type: "member",
        status: "penalized",
      },
      {
        id: "active-member",
        name: "Membro ativo",
        type: "member",
        status: "active",
      },
    );

    hoisted.db.guests.push({
      id: "guest-1",
      name: "Convidado",
    });

    for (let index = 0; index < 20; index += 1) {
      hoisted.db.game_registrations.push({
        id: `main-${index}`,
        game_id: gameId,
        slot: "main",
        registered_at: "2026-09-24T22:00:00Z",
        left_at: null,
      });
    }

    hoisted.db.game_registrations.push(
      {
        id: "penalized-registration",
        game_id: gameId,
        player_id: "penalized-member",
        slot: "waitlist",
        registered_at: "2026-09-24T22:30:00Z",
        left_at: null,
      },
      {
        id: "active-member-registration",
        game_id: gameId,
        player_id: "active-member",
        slot: "waitlist",
        registered_at: "2026-09-24T22:25:00Z",
        left_at: null,
      },
      {
        guest_approval_status: "approved",
        id: "guest-registration",
        game_id: gameId,
        guest_id: "guest-1",
        slot: "guests",
        registered_at: guestRegisteredAt,
        left_at: null,
      },
    );

    const migrated = await autoMigrateGuests(gameId);

    expect(migrated).toBe(true);
    expect(
      hoisted.db.game_registrations.find(
        (row) => row.id === "guest-registration",
      ),
    ).toMatchObject({
      slot: "waitlist",
      registered_at: guestRegisteredAt,
      slot_entered_at: expect.any(String),
    });
    expect(
      hoisted.db.game_registrations.find(
        (row) => row.id === "active-member-registration",
      ),
    ).toMatchObject({
      slot: "main",
      slot_entered_at: expect.any(String),
    });
    expect(
      hoisted.db.game_registrations.find(
        (row) => row.id === "penalized-registration",
      ),
    ).toMatchObject({
      slot: "waitlist",
    });

    const activeMain = hoisted.db.game_registrations.filter(
      (row) => row.game_id === gameId && row.slot === "main" && !row.left_at,
    );
    expect(activeMain).toHaveLength(21);

    vi.useRealTimers();
  });
});
