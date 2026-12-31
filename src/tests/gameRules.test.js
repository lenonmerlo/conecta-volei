import { describe, expect, it } from "vitest";
import { GAME_DAYS } from "../domain/constants";
import {
  isGuestAllowedInMainList,
  isListOpen,
  isMemberPriorityWindow,
  isVotingOpen,
} from "../domain/gameRules";

describe("gameRules", () => {
  describe("isListOpen", () => {
    it("abre para domingo na quinta a noite", () => {
      const thursday20h = new Date(2026, 4, 28, 20, 0, 0);
      expect(isListOpen(GAME_DAYS.SUNDAY, thursday20h)).toBe(true);
    });

    it("nao abre para domingo na quarta", () => {
      const wednesday20h = new Date(2026, 4, 27, 20, 0, 0);
      expect(isListOpen(GAME_DAYS.SUNDAY, wednesday20h)).toBe(false);
    });

    it("retorna false para jogo extra", () => {
      const saturday = new Date(2026, 4, 30, 12, 0, 0);
      expect(isListOpen("extra", saturday)).toBe(false);
    });
  });

  describe("isMemberPriorityWindow", () => {
    it("retorna true dentro da janela (quinta 19h)", () => {
      const thursday19h = {
        getDay: () => 4,
        getHours: () => 19,
        getMinutes: () => 0,
      };

      expect(isMemberPriorityWindow(thursday19h)).toBe(true);
    });

    it("membro mantém prioridade na quinta antes da abertura", () => {
      const thursday18h = {
        getDay: () => 4,
        getHours: () => 18,
        getMinutes: () => 0,
      };

      expect(isMemberPriorityWindow(thursday18h)).toBe(true);
    });

    it("retorna true na sexta durante a janela", () => {
      const friday22h = {
        getDay: () => 5,
        getHours: () => 22,
        getMinutes: () => 10,
      };

      expect(isMemberPriorityWindow(friday22h)).toBe(true);
    });

    it("membro mantém prioridade no sábado", () => {
      const saturday = {
        getDay: () => 6,
        getHours: () => 0,
        getMinutes: () => 0,
      };

      expect(isMemberPriorityWindow(saturday)).toBe(true);
    });
  });

  describe("isGuestAllowedInMainList", () => {
    it("convidado não entra no sábado mesmo aprovado", () => {
      const saturday = new Date(2026, 4, 30, 10, 0, 0);
      expect(isGuestAllowedInMainList(saturday, true)).toBe(false);
    });

    it("retorna false na quinta", () => {
      const thursday = new Date(2026, 4, 28, 10, 0, 0);
      expect(isGuestAllowedInMainList(thursday)).toBe(false);
    });
  });

  describe("isVotingOpen", () => {
    const sundayGame = { day: "sunday", date: "2026-05-31" };

    it("retorna false antes das 12h de domingo", () => {
      const before = new Date(2026, 4, 31, 11, 59, 0);
      expect(isVotingOpen(sundayGame, before)).toBe(false);
    });

    it("retorna true as 12h de domingo", () => {
      const noon = new Date(2026, 4, 31, 12, 0, 0);
      expect(isVotingOpen(sundayGame, noon)).toBe(true);
    });

    it("retorna true as 17h59 de domingo", () => {
      const beforeClose = new Date(2026, 4, 31, 17, 59, 0);
      expect(isVotingOpen(sundayGame, beforeClose)).toBe(true);
    });

    it("retorna false as 18h de domingo", () => {
      const closeTime = new Date(2026, 4, 31, 18, 0, 0);
      expect(isVotingOpen(sundayGame, closeTime)).toBe(false);
    });

    it("retorna false para jogo extraordinario", () => {
      const extraGame = { day: "other", date: "2026-06-03" };
      const now = new Date(2026, 5, 3, 13, 0, 0);
      expect(isVotingOpen(extraGame, now)).toBe(false);
    });
  });
});
