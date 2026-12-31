import { useEffect, useState } from "react";
import { useAuth } from "../../app/AuthContext";
import { getGameRegistrations, getGuestsByInviterFromTable, isPlayerRegistered, joinGame, leaveGame, registerGuest, removeGuest } from "../../services/supabaseService.js";
import Button from "../Button/Button";
import "./JoinList.css";

function restriction(status) {
  return { inactive: "Seu cadastro está inativo e não pode realizar inscrições.", blocked: "Seu acesso está bloqueado e não pode realizar inscrições.", suspended: "Você está suspenso e não pode realizar inscrições nesta rodada." }[status];
}

export default function JoinList({ game, onUpdate, registrations: providedRows }) {
  const { user } = useAuth();
  const [fetchedRows, setRows] = useState([]);
  const [fetchedGuests, setGuests] = useState([]);
  const shared = providedRows !== undefined;
  const rows = providedRows ?? fetchedRows;
  const guests = shared ? rows.filter((row) => row.guest_id &&
    (row.guest?.invited_by === user?.id || row.invited_by === user?.id)) : fetchedGuests;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [gender, setGender] = useState("M");
  const [setter, setSetter] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const mine = rows.find((row) => row.player_id === user?.id);

  useEffect(() => {
    if (shared) return undefined;
    let active = true;
    Promise.all([getGameRegistrations(game.id), user?.id ? getGuestsByInviterFromTable(game.id, user.id) : Promise.resolve([])])
      .then(([registrations, myGuests]) => { if (active) { setRows(registrations || []); setGuests(myGuests || []); } })
      .catch(() => { if (active) setError("Não foi possível carregar as inscrições."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [game.id, user?.id, shared]);

  async function refresh() {
    if (shared) { await onUpdate(); return; }
    const [registrations, myGuests] = await Promise.all([getGameRegistrations(game.id), getGuestsByInviterFromTable(game.id, user.id)]);
    setRows(registrations || []); setGuests(myGuests || []); onUpdate();
  }

  async function run(action) {
    if (busy || !user) return;
    setBusy(true); setError("");
    try { await action(); } catch { setError("Não foi possível concluir. Confira sua conexão."); }
    finally { setBusy(false); }
  }

  function joinSelf() {
    run(async () => {
      if (restriction(user.status)) { setError(restriction(user.status)); return; }
      if (mine || (!shared && await isPlayerRegistered(game.id, user.id))) { setError("Jogador já está na lista."); return; }
      const slot = rows.filter((row) => row.slot === "main").length < 21 ? "main" : "waitlist";
      if (!await joinGame(game.id, user.id, slot)) { setError("Não foi possível entrar na lista."); return; }
      setNotice(user.status === "penalized" ? "Você está penalizado e entrará na lista de espera" : "Inscrição realizada.");
      await refresh();
    });
  }

  function leave() {
    run(async () => {
      if (!await leaveGame(game.id, user.id)) { setError("Não foi possível sair da lista."); return; }
      setNotice("Inscrição retirada."); await refresh();
    });
  }

  function requestLeave() {
    const cutoff = new Date(`${String(game.date).slice(0, 10)}T00:00:00`);
    cutoff.setDate(cutoff.getDate() - 1); cutoff.setHours(21, 0, 0, 0);
    if (game.day === "sunday" && mine?.slot === "main" && Date.now() >= cutoff.getTime()) setConfirmLeave(true);
    else leave();
  }

  function requestGuest() {
    run(async () => {
      if (restriction(user.status)) { setError(restriction(user.status)); return; }
      if (!name.trim()) { setError("Informe o nome do convidado."); return; }
      if (rows.some((row) => (row.guest?.name || row.guest_name || "").trim().toLocaleLowerCase("pt-BR") === name.trim().toLocaleLowerCase("pt-BR"))) { setError("Convidado já solicitado nesta partida."); return; }
      const result = await registerGuest(name.trim(), gender, user.id, setter);
      if (!result.success || !result.guest?.id) { setError(result.error || "Não foi possível cadastrar o convidado."); return; }
      if (!await joinGame(game.id, null, "guests", null, user.id, result.guest.id)) { setError("Não foi possível solicitar o convidado."); return; }
      setAdding(false); setName(""); setSetter(false);
      setNotice("Solicitação enviada. A entrada depende da aprovação de um administrador e só é liberada domingo às 6h, após os membros.");
      await refresh();
    });
  }

  if (loading && !shared) return <div className="join-list"><p className="join-list__info">Carregando lista...</p></div>;
  if (!user) return null;
  return <div className="join-list">
    {mine && <p className="join-list__info">Voce esta inscrito neste jogo.</p>}
    <p className="join-list__info">Cada membro faz sua própria inscrição. Convidados precisam de aprovação e só podem ocupar vagas domingo a partir das 6h, com prioridade para membros.</p>
    {error && <p className="join-list__error" role="alert">{error}</p>}
    {notice && <p className="join-list__info" role="status">{notice}</p>}
    <div className="join-list__actions">
      {mine ? <Button variant="danger" onClick={requestLeave} disabled={busy}>Sair da lista</Button> : <Button onClick={joinSelf} disabled={busy}>Entrar na lista</Button>}
      <Button variant="secondary" disabled={busy} onClick={() => setAdding((value) => !value)}>Solicitar convidado</Button>
    </div>
    {guests.length > 0 && <div className="join-list__my-guests"><p className="join-list__info">Seus convidados:</p><ul className="join-list__results">
      {guests.map((row) => <li key={row.id} className="join-list__result join-list__result--guest"><span>{row.guest?.name || row.guest_name || "Convidado"}<small className="guest-approval-label">{row.guest_approval_status === "approved" ? row.slot === "guests" ? "Aprovado · aguarda liberação domingo às 6h" : "Aprovado" : "Aguardando aprovação"}</small></span><button type="button" className="join-list__remove-guest" disabled={busy} onClick={() => run(async () => { if (!await removeGuest(row.id)) { setError("Não foi possível remover o convidado."); return; } await refresh(); })}>Remover</button></li>)}
    </ul></div>}
    {adding && <div className="join-list__guest">
      <label htmlFor="guest-name">Nome do convidado</label><input id="guest-name" placeholder="Nome do convidado" value={name} onChange={(event) => setName(event.target.value)} disabled={busy} />
      <label htmlFor="guest-position">Posição</label><select id="guest-position" value={setter ? "setter" : "line"} onChange={(event) => setSetter(event.target.value === "setter")} disabled={busy}><option value="line">Qualquer posição</option><option value="setter">Levantador</option></select>
      <label htmlFor="guest-gender">Gênero</label><select id="guest-gender" value={gender} onChange={(event) => setGender(event.target.value)} disabled={busy}><option value="M">Masculino</option><option value="F">Feminino</option></select>
      <div className="join-list__actions"><Button onClick={requestGuest} disabled={busy}>{busy ? "Enviando..." : "Enviar para aprovação"}</Button><Button variant="secondary" disabled={busy} onClick={() => setAdding(false)}>Cancelar</Button></div>
    </div>}
    {confirmLeave && <div className="join-list__modal-backdrop"><div className="join-list__modal" role="dialog" aria-modal="true" aria-label="Confirmar saída"><p className="join-list__modal-text">Atencao: ao sair da lista agora voce sera penalizado e nao tera prioridade no proximo domingo. Deseja continuar?</p><div className="join-list__actions"><Button variant="secondary" disabled={busy} onClick={() => setConfirmLeave(false)}>Cancelar</Button><Button variant="danger" disabled={busy} onClick={() => { setConfirmLeave(false); leave(); }}>Confirmar e sair</Button></div></div></div>}
  </div>;
}
