import { describe, expect, it } from "vitest";
import {
  canReleaseGuest,
  getWaitlistPriority,
  resolveJoinSlot,
} from "../services/supabase/registrationRules";

const game = { day: "sunday", date: "2027-01-03" };

describe("liberação de convidados", () => {
  it.each([
    ["2027-01-03T08:59:59Z", "approved", false],
    ["2027-01-03T09:00:00Z", "approved", true],
    ["2027-01-03T09:00:00Z", "pending", false],
    ["2027-01-03T09:00:00Z", "rejected", false],
  ])("em %s, aprovação %s permite entrada: %s", (at, status, allowed) => {
    expect(canReleaseGuest(game, { guest_approval_status: status }, new Date(at)))
      .toBe(allowed);
  });

  it("mantém a solicitação pendente fora da lista mesmo após as 6h", () => {
    expect(resolveJoinSlot({ game, isGuest: true, hasMainSpot: true,
      now: new Date("2027-01-03T10:00:00Z") })).toBe("guests");
  });

  it("prioriza até membros inscritos depois de convidados já aprovados", () => {
    const rows = [
      { id: "guest", slot: "waitlist", guest_approval_status: "approved", registered_at: "2027-01-01T12:00:00Z" },
      { id: "penalized", player_id: "p2", slot: "waitlist", player: { type: "member", status: "penalized" } },
      { id: "member", player_id: "p1", slot: "waitlist", registered_at: "2027-01-03T10:00:00Z", player: { type: "member", status: "active" } },
    ];
    expect(rows.sort((a, b) => getWaitlistPriority(a) - getWaitlistPriority(b))
      .map((row) => row.id)).toEqual(["member", "penalized", "guest"]);
  });
});
