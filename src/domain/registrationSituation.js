import { isListOpen } from "./gameRules";

export function getRegistrationSituation(game, registrations, playerId, now = new Date()) {
  const rows = registrations.filter((row) => !row.left_at);
  const mine = rows.find((row) => row.player_id === playerId);
  const open = game?.day === "sunday" ? isListOpen(game, now) : true;

  if (mine?.slot === "main") return { title: "Sua vaga está confirmada!", detail: "Você está na lista principal. Bora pra quadra?", action: "Ver minha inscrição", open };
  if (mine?.slot === "waitlist") {
    const position = rows.filter((row) => row.slot === "waitlist").findIndex((row) => row.id === mine.id) + 1;
    return { title: `Você está em ${position}º na espera`, detail: "Essa é sua posição atual. Ela pode mudar conforme as regras de prioridade.", action: "Acompanhar lista", open };
  }
  if (mine?.slot === "guests") return { title: "Seu nome está na lista de convidados", detail: mine.guest_approval_status === "approved" ? "Aprovado. Aguarde domingo às 6h e as vagas após os membros." : "Aguardando aprovação de um administrador. A entrada só é liberada domingo às 6h.", action: "Acompanhar lista", open };
  if (!open) return { title: "A lista ainda está fechada", detail: "Para o jogo de domingo, as inscrições abrem quinta às 19h.", action: null, open };
  return { title: "Bora jogar?", detail: "Você ainda não está inscrito nesta partida.", action: "Ver lista e participar", open };
}
