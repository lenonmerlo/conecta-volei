import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import Home from "../pages/Home/Home";

const api = vi.hoisted(() => ({
  games: vi.fn(), counts: vi.fn(), announcements: vi.fn(), stats: vi.fn(),
}));
vi.mock("../app/AuthContext", () => ({ useAuth: () => ({ user: { id: "p1" } }) }));
vi.mock("../services/supabaseService.js", () => ({
  getGames: api.games, getRegistrationCountsByGame: api.counts,
  getActiveAnnouncements: api.announcements, getPlayerStats: api.stats,
}));
vi.mock("../lib/supabase", () => ({ supabase: {
  channel: () => ({ on() { return this; }, subscribe() { return this; } }),
  removeChannel: vi.fn(),
} }));
vi.mock("../components/GameCard/GameCard", () => ({ default: ({ game }) => <p>{game.location} · {game.registeredCount} inscritos</p> }));
vi.mock("../components/RegistrationSituation/RegistrationSituation", () => ({ default: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  api.games.mockResolvedValue([
    { id: "next", day: "sunday", date: "2099-01-04", time: "09:00", location: "Quadra", status: "active" },
    { id: "old", day: "sunday", date: "2020-01-05", time: "09:00", status: "active" },
  ]);
  api.counts.mockResolvedValue({ next: 7 });
  api.announcements.mockReturnValue(new Promise(() => {}));
  api.stats.mockReturnValue(new Promise(() => {}));
});

it("mostra jogos e contagens mesmo com estatísticas e avisos ainda pendentes", async () => {
  const view = render(<MemoryRouter><Home /></MemoryRouter>);
  expect(await screen.findByText("Quadra · 7 inscritos")).toBeInTheDocument();
  expect(screen.queryByText("Carregando jogos...")).not.toBeInTheDocument();
  expect(api.counts.mock.calls[0][0].map((game) => game.id)).toEqual(["next"]);
  expect(api.stats).toHaveBeenCalledWith("p1", { mode: "streak" });
  view.rerender(<MemoryRouter><Home /></MemoryRouter>);
  await waitFor(() => expect(api.games).toHaveBeenCalledTimes(1));
});

it("falha nos dados secundários não impede carregar os jogos", async () => {
  api.announcements.mockRejectedValue(new Error("offline"));
  api.stats.mockRejectedValue(new Error("offline"));
  render(<MemoryRouter><Home /></MemoryRouter>);
  expect(await screen.findByText("Quadra · 7 inscritos")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
