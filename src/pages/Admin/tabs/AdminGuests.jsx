import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../../app/AuthContext";
import { isAdmin } from "../../../domain/admins";
import { isGuestRegistration } from "../../../services/supabase/registrationRules";
import { decideGuestRegistration, getGames, getGameRegistrations } from "../../../services/supabaseService.js";
import Button from "../../../components/Button/Button";

export default function AdminGuests() {
  const { user } = useAuth();
  const [games, setGames] = useState([]);
  const [gameId, setGameId] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    getGames({ throwOnError: true }).then((items) => {
      if (!active) return;
      const available = items.filter((game) => game.status === "active");
      setGames(available); setGameId(available[0]?.id || ""); setLoading(false);
    }).catch(() => { if (active) { setError("Não foi possível carregar as partidas."); setLoading(false); } });
    return () => { active = false; };
  }, []);

  const loadRows = useCallback(async () => {
    if (!gameId) return;
    const registrations = await getGameRegistrations(gameId, { autoMigrate: false, throwOnError: true });
    setRows(registrations.filter(isGuestRegistration));
  }, [gameId]);

  useEffect(() => {
    let active = true;
    if (!gameId) return undefined;
    getGameRegistrations(gameId, { autoMigrate: false, throwOnError: true }).then((registrations) => {
      if (active) setRows(registrations.filter(isGuestRegistration));
    }).catch(() => { if (active) setError("Não foi possível carregar os convidados. Confira se a migration foi aplicada."); });
    return () => { active = false; };
  }, [gameId]);

  async function decide(row, decision) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await decideGuestRegistration(row, decision, user);
      if (!result.success) { setError(result.error); return; }
      setNotice(decision === "approved" ? "Convidado aprovado. A vaga depende da liberação de domingo às 6h e da prioridade dos membros." : "Solicitação recusada.");
      await loadRows();
    } catch { setError("Não foi possível avaliar o convidado. Atualize e tente novamente."); }
    finally { setBusy(false); }
  }

  if (!isAdmin(user)) return null;
  return <div className="admin-tab admin-guests">
    <h3>Aprovação de convidados</h3>
    <p>A aprovação vale só para esta partida. Convidados aguardam até domingo às 6h; membros têm prioridade na lista de espera.</p>
    {loading && <p>Carregando partidas...</p>}
    {!loading && !games.length && <p>Nenhuma partida ativa.</p>}
    {games.length > 0 && <label>Partida<select className="admin-tab__select" value={gameId} disabled={busy} onChange={(event) => { setGameId(event.target.value); setRows([]); setError(""); setNotice(""); }}>{games.map((game) => <option key={game.id} value={game.id}>{String(game.date).slice(0, 10).split("-").reverse().join("/")} · {game.location}</option>)}</select></label>}
    <Button size="sm" variant="secondary" disabled={busy || !gameId} onClick={() => loadRows().catch(() => setError("Não foi possível atualizar os convidados."))}>Atualizar convidados</Button>
    {error && <p role="alert" className="join-list__error">{error}</p>}
    {notice && <p role="status" className="draw-notice">{notice}</p>}
    {gameId && !rows.length && <p>Nenhum convidado ativo nesta partida.</p>}
    <ul className="admin-tab__list">{rows.map((row) => <li className="admin-tab__item" key={row.id}>
      <div className="admin-tab__info"><strong>{row.guest?.name || row.guest_name || row.player?.name || "Convidado"}</strong><span>Convidado por {row.inviter?.name || "membro não identificado"}</span><small className="guest-approval-label">{row.guest_approval_status === "approved" ? row.slot === "guests" ? "Aprovado · aguardando liberação" : row.slot === "main" ? "Aprovado · lista principal" : "Aprovado · lista de espera" : "Aguardando aprovação"}</small></div>
      {row.guest_approval_status !== "approved" && <div className="admin-tab__actions"><Button size="sm" variant="success" disabled={busy} onClick={() => decide(row, "approved")}>Aprovar</Button><Button size="sm" variant="danger" disabled={busy} onClick={() => decide(row, "rejected")}>Recusar</Button></div>}
    </li>)}</ul>
  </div>;
}
