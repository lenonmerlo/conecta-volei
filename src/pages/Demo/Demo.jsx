import { useState } from "react";
import { Link } from "react-router-dom";
import { createDemoPlayers } from "../../mocks/demoPlayers";
import { getPlayingPositionLabel } from "../../domain/playerPosition";
import { getRegistrationSituation } from "../../domain/registrationSituation";
import AdminDraw from "../Admin/tabs/AdminDraw";
import "./Demo.css";

export default function Demo() {
  const [tab, setTab] = useState("home");
  const [slot, setSlot] = useState("main");
  const players = createDemoPlayers();
  const game = { day: "sunday", force_open: true };
  const rows = slot === "none" ? [] : [
    { id: "waiting-demo", player_id: "other-demo", slot: "waitlist" },
    { id: "my-demo", player_id: "me-demo", slot },
  ];
  const situation = getRegistrationSituation(game, rows, "me-demo");

  return (
    <main className="demo-page">
      <header className="demo-page__header">
        <div><p className="demo-page__eyebrow">Conecta · espaço para experimentar</p><h1>Uma quadra só de teste</h1><p>Todos os nomes e inscrições desta página são fictícios. Nada aqui é enviado ao banco.</p></div>
        <Link to="/">Voltar ao app</Link>
      </header>
      <nav className="demo-tabs" aria-label="Telas de demonstração">
        {[["home", "Início"], ["athletes", "Atletas"], ["draw", "Sorteio"]].map(([key, label]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
      </nav>
      {tab === "home" && <section className="demo-home">
        <label className="demo-scenario">Experimente sua situação
          <select value={slot} onChange={(event) => setSlot(event.target.value)}>
            <option value="main">Vaga confirmada</option><option value="waitlist">Na espera</option><option value="guests">Convidado</option><option value="none">Sem inscrição</option>
          </select>
        </label>
        <div className="home-situation"><p className="home-situation__eyebrow">Partida fictícia · domingo às 9h</p><h3>{situation.title}</h3><p>{situation.detail}</p>
          {slot !== "main" && <button type="button" className="home-situation__action" onClick={() => setSlot("main")}>Simular minha confirmação</button>}
        </div>
        <div className="demo-match"><h2>Domingo tem vôlei 🏐</h2><p>Quadra de demonstração</p><p>{slot === "main" ? 18 : 17} de 21 vagas preenchidas</p><p>Experimente também Atletas e Sorteio nas abas acima.</p></div>
      </section>}
      {tab === "athletes" && <section aria-label="Atletas fictícios" className="demo-athletes">
        {players.map((player) => <article className="demo-athlete" key={player.id}><span className="demo-athlete__avatar" aria-hidden="true">{player.name[0]}</span><div><h2>{player.name}</h2><p>{getPlayingPositionLabel(player)}</p></div></article>)}
      </section>}
      {tab === "draw" && <AdminDraw demo />}
    </main>
  );
}
