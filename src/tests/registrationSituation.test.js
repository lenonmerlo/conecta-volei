import { describe, expect, it } from "vitest";
import { getRegistrationSituation } from "../domain/registrationSituation";

const game = { day: "sunday", date: "2027-01-03" };

describe("situação pessoal no jogo", () => {
  it("mostra confirmação e ignora inscrições encerradas", () => {
    const rows = [
      { id: "old", player_id: "me", slot: "waitlist", left_at: "2026-12-31T21:00:00Z" },
      { id: "new", player_id: "me", slot: "main" },
    ];
    expect(getRegistrationSituation(game, rows, "me", new Date(2027, 0, 2)).title).toBe("Sua vaga está confirmada!");
  });

  it("usa a ordem recebida da fila e não mistura vagas principais nem inscrições encerradas", () => {
    const rows = [
      { id: "left", player_id: "left", slot: "waitlist", left_at: "2026-12-31" },
      { id: "main", player_id: "main", slot: "main" },
      { id: "first", player_id: "first", slot: "waitlist" },
      { id: "mine", player_id: "me", slot: "waitlist" },
    ];
    expect(getRegistrationSituation(game, rows, "me", new Date(2027, 0, 2)).title).toBe("Você está em 2º na espera");
  });

  it("não oferece inscrição antes da abertura e respeita abertura forçada", () => {
    const now = new Date(2026, 11, 30, 12);
    expect(getRegistrationSituation(game, [], "me", now).action).toBeNull();
    expect(getRegistrationSituation({ ...game, force_open: true }, [], "me", now).action).toBe("Ver lista e participar");
  });

  it("diferencia lista de convidados de espera", () => {
    expect(getRegistrationSituation(game, [{ player_id: "me", slot: "guests" }], "me", new Date(2027, 0, 2)).title).toContain("convidados");
  });
});
