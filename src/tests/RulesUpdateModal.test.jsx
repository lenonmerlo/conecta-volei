import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import RulesUpdateModal from "../components/RulesUpdateModal/RulesUpdateModal";
import App from "../app/App";
import { getRulesUpdates } from "../domain/rulesUpdates";
import { CURRENT_RULES_VERSION } from "../domain/rulesVersion";

const auth = vi.hoisted(() => ({ value: {} }));
vi.mock("../app/AuthContext", () => ({
  useAuth: () => auth.value,
  AuthProvider: ({ children }) => children,
}));
vi.mock("../pages/Home/Home", () => ({ default: () => <p>Página inicial</p> }));
vi.mock("../pages/Rules/Rules", () => ({ default: () => <p>Regulamento completo</p> }));
vi.mock("../components/BottomNav/BottomNav", () => ({ default: () => null }));

const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.removeAttribute("open"); } });
});
afterAll(() => {
  if (originalShow) Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShow);
  else delete HTMLDialogElement.prototype.showModal;
  if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, "close", originalClose);
  else delete HTMLDialogElement.prototype.close;
});
beforeEach(() => {
  window.history.replaceState({}, "", "/");
  auth.value = {
    user: { id: "p1", acceptedRules: true, rulesAcceptedVersion: "2026-09-20" },
    needsRulesAcceptance: true,
    acceptCurrentRules: vi.fn().mockResolvedValue({ success: true }),
    logout: vi.fn(),
  };
});

describe("aceite das alterações na home", () => {
  it("mostra os trechos alterados sem incluir regras que permaneceram iguais", () => {
    render(<RulesUpdateModal />);
    expect(screen.getByRole("dialog", { name: "Atualizamos as regras" })).toBeVisible();
    expect(screen.getByText(/1.6. Cada jogador/)).toBeInTheDocument();
    expect(screen.queryByText(/1.1. A lista/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tempo mínimo/)).not.toBeInTheDocument();
  });

  it("exige marcar a caixa antes de salvar o aceite", async () => {
    render(<RulesUpdateModal />);
    const confirm = screen.getByRole("button", { name: "Confirmar e continuar" });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(auth.value.acceptCurrentRules).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Li, entendi/ }));
    fireEvent.click(confirm);
    await waitFor(() => expect(auth.value.acceptCurrentRules).toHaveBeenCalledTimes(1));
  });

  it("mantém o modal aberto se o banco falhar e permite tentar novamente", async () => {
    auth.value.acceptCurrentRules.mockRejectedValueOnce(new Error("offline"));
    render(<RulesUpdateModal />);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar e continuar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Verifique a conexão/);
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirmar e continuar" })).toBeEnabled();
  });

  it("abre a home com o modal ao acessar outra aba com versão antiga", async () => {
    window.history.replaceState({}, "", "/athletes");
    const view = render(<App />);
    expect(await screen.findByText("Página inicial")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
    expect(screen.getByRole("dialog")).toBeVisible();
    auth.value = { ...auth.value, needsRulesAcceptance: false, user: { ...auth.value.user, rulesAcceptedVersion: CURRENT_RULES_VERSION } };
    view.rerender(<App />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("mantém a leitura completa para quem nunca aceitou o regulamento", async () => {
    auth.value.user = { ...auth.value.user, acceptedRules: false };
    render(<App />);
    expect(await screen.findByText("Regulamento completo")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/rules");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("exibe texto completo quando não há histórico e nenhuma alteração para a versão atual", () => {
    expect(getRulesUpdates(null).some((section) => section.id === "rodizio")).toBe(true);
    expect(getRulesUpdates(CURRENT_RULES_VERSION)).toEqual([]);
  });
});
