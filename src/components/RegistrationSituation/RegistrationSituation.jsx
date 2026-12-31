import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getRegistrationSituation } from "../../domain/registrationSituation";
import { getGameContext, getGameRegistrations } from "../../services/supabaseService.js";

export default function RegistrationSituation({ game, playerId, now, refreshKey }) {
  const [state, setState] = useState({ gameId: null, rows: [], error: false });

  useEffect(() => {
    let active = true;
    getGameContext(game.id)
      .then((context) => getGameRegistrations(game.id, { context, autoMigrate: false, throwOnError: true }))
      .then((rows) => {
        if (active) setState({ gameId: game.id, rows, error: false });
      })
      .catch(() => {
        if (active) setState({ gameId: game.id, rows: [], error: true });
      });
    return () => { active = false; };
  }, [game.id, refreshKey]);

  const situation = getRegistrationSituation(game, state.rows, playerId, new Date(now));
  const date = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(new Date(`${String(game.date).slice(0, 10)}T12:00:00`));

  return (
    <section className="home-situation" aria-label="Sua situação no próximo jogo">
      <p className="home-situation__eyebrow">Seu próximo encontro · {date} às {String(game.time).slice(0, 5)}</p>
      {state.gameId !== game.id ? <p>Conferindo sua inscrição...</p> : state.error ? (
        <p role="status">Não foi possível conferir sua inscrição. Atualize a página para tentar novamente.</p>
      ) : <>
        <h3>{situation.title}</h3>
        <p>{situation.detail}</p>
        {situation.action && situation.open && <Link className="home-situation__action" to={`/game/${game.id}`}>{situation.action}</Link>}
      </>}
    </section>
  );
}
