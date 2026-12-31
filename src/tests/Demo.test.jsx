import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  getGameRegistrations: vi.fn(),
  getGames: vi.fn(),
  saveGameTeams: vi.fn(),
}));

vi.mock("../services/supabaseService.js", () => services);

import Demo from "../pages/Demo/Demo";

describe("demonstração isolada", () => {
  beforeEach(() => vi.clearAllMocks());

  it("simula inscrição, sorteia e troca jogadores sem consultar nem salvar no banco", () => {
    render(<MemoryRouter><Demo /></MemoryRouter>);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "none" } });
    expect(screen.getByText("Bora jogar?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Simular minha confirmação" }));
    expect(screen.getByText("Sua vaga está confirmada!")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sorteio", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Sortear times" }));
    expect(screen.getByText("Time A")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar times" })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /^Trocar jogador / })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /^Trocar com / }).find((button) => !button.disabled));
    expect(screen.getByText(/Troca realizada/)).toBeInTheDocument();

    expect(services.getGames).not.toHaveBeenCalled();
    expect(services.getGameRegistrations).not.toHaveBeenCalled();
    expect(services.saveGameTeams).not.toHaveBeenCalled();
  });
});
