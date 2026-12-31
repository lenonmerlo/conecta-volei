// Aba de sorteio de times do painel admin

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../components/Button/Button";
import { isListOpen } from "../../../domain/gameRules";
import { drawTeams, swapPlayers } from "../../../domain/teamDraw";
import { getPlayingPosition, getPlayingPositionLabel } from "../../../domain/playerPosition";
import { createDemoPlayers } from "../../../mocks/demoPlayers";
import {
  getGameRegistrations,
  getGames,
  saveGameTeams,
} from "../../../services/supabaseService.js";
import "./AdminDraw.css";
import "./AdminTabs.css";

function renderRoleBadges(player) {
  return (
    <span className="admin-draw__role-badges">
      {player.is_captain && (
        <span className="admin-draw__badge admin-draw__badge--captain">C</span>
      )}
      {player.is_setter && (
        <span className="admin-draw__badge admin-draw__badge--setter">L</span>
      )}
    </span>
  );
}

function normalizePlayer(player) {
  const position = getPlayingPosition(player);
  return {
    id: player.id,
    name: player.name,
    nickname: player.nickname || null,
    gender: player.gender,
    skillLevel: Number(player.skill_level ?? player.skillLevel ?? 3),
    is_captain: Boolean(player.is_captain),
    is_setter: position === "setter",
    position,
    favorite_position: player.favorite_position || null,
    status: player.status,
    type: player.type,
  };
}

function normalizeGuest(guest) {
  return {
    id: `guest-${guest.id}`,
    name: guest.name,
    nickname: null,
    gender: guest.gender || null,
    skillLevel: Number(guest.skill_level ?? 3),
    is_captain: false,
    is_setter: Boolean(guest.is_setter),
    position: guest.is_setter ? "setter" : "all-around",
    status: "active",
    type: "guest",
  };
}

function normalizeGame(game) {
  return {
    id: game.id,
    day: game.day,
    date: game.date,
    time: game.time,
  };
}

function getGameDateTime(game) {
  if (!game?.date) return null;

  const timeRaw = (game.time || "00:00").toString();
  const hhmm = timeRaw.length >= 5 ? timeRaw.slice(0, 5) : "00:00";
  const dateTime = new Date(`${game.date}T${hhmm}:00`);

  if (Number.isNaN(dateTime.getTime())) return null;
  return dateTime;
}

function getDefaultGameId(games) {
  if (!games || games.length === 0) return "";

  const now = new Date();

  const activeGames = games.filter((game) => isListOpen(game.day, now));
  if (activeGames.length > 0) {
    const sortedActive = [...activeGames].sort((a, b) => {
      const aTime = getGameDateTime(a)?.getTime() || Number.MAX_SAFE_INTEGER;
      const bTime = getGameDateTime(b)?.getTime() || Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });
    return sortedActive[0].id;
  }

  const upcomingGames = games
    .map((game) => ({ game, dateTime: getGameDateTime(game) }))
    .filter(
      (entry) => entry.dateTime && entry.dateTime.getTime() >= now.getTime(),
    )
    .sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime());

  if (upcomingGames.length > 0) return upcomingGames[0].game.id;

  return games[0].id;
}

function AdminDraw({ demo = false }) {
  const navigate = useNavigate();
  const [teams, setTeams] = useState(null);
  const [swap, setSwap] = useState(null); // { teamIndex, playerId }
  const [games, setGames] = useState([]);
  const [selectedGameId, setSelectedGameId] = useState("");
  const [players, setPlayers] = useState(() => demo ? createDemoPlayers() : []);
  const [loading, setLoading] = useState(!demo);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const eligiblePlayers = players.slice(0, 21);
  const setterCount = eligiblePlayers.filter((player) => getPlayingPosition(player) === "setter").length;
  const teamCount = eligiblePlayers.length < 12 ? 0 : eligiblePlayers.length <= 14 ? 2 : 3;
  const selectedPlayer = swap && teams?.[swap.teamIndex]?.players.find((player) => player.id === swap.playerId);

  useEffect(() => {
    if (demo) return undefined;
    let active = true;

    async function loadGames() {
      setLoading(true);
      setError("");

      const data = await getGames();
      if (!active) return;

      const normalizedGames = (data || []).map(normalizeGame);
      setGames(normalizedGames);
      setSelectedGameId((prev) => {
        const prevExists = normalizedGames.some(
          (game) => String(game.id) === String(prev),
        );
        if (prev && prevExists) return prev;
        return getDefaultGameId(normalizedGames);
      });
      setLoading(false);
    }

    loadGames();

    return () => {
      active = false;
    };
  }, [demo]);

  useEffect(() => {
    if (demo) return undefined;
    let active = true;

    async function loadMainListPlayers() {
      if (!selectedGameId) {
        setPlayers([]);
        return;
      }

      setLoadingPlayers(true);
      setError("");

      const registrations = await getGameRegistrations(selectedGameId, { autoMigrate: false });
      if (!active) return;

      const mainPlayers = (registrations || [])
        .filter((registration) => registration.slot === "main")
        .map((registration) => {
          if (registration.player) return normalizePlayer(registration.player);
          if (registration.guest_id && registration.guest) {
            return normalizeGuest(registration.guest);
          }
          return null;
        })
        .filter(Boolean);

      setPlayers(mainPlayers);
      setTeams(null);
      setSwap(null);
      setLoadingPlayers(false);
    }

    loadMainListPlayers();

    return () => {
      active = false;
    };
  }, [selectedGameId, demo]);

  function handleDraw() {
    if (!demo && !selectedGameId) {
      setError("Selecione um jogo para sortear.");
      return;
    }

    if (players.length < 12) {
      setError("São necessários pelo menos 12 jogadores para sortear.");
      return;
    }

    const eligible = players.slice(0, 21);
    setTeams(drawTeams(eligible));
    setSwap(null);
    setError("");
    setNotice("");
  }

  function handleSelectForSwap(teamIndex, playerId) {
    if (!swap) {
      setSwap({ teamIndex, playerId });
      return;
    }

    if (swap.teamIndex === teamIndex && swap.playerId === playerId) {
      setSwap(null);
      return;
    }

    if (swap.teamIndex === teamIndex) {
      setNotice("Escolha um jogador de outro time para concluir a troca.");
      return;
    }

    setTeams((prev) =>
      swapPlayers(prev, swap.teamIndex, swap.playerId, teamIndex, playerId),
    );
    setSwap(null);
    setNotice("Troca realizada. Confira os jogadores e o equilíbrio dos times antes de confirmar.");
  }

  async function handleConfirm() {
    if (demo || saving || !selectedGameId || !teams) return;

    setSaving(true);
    let success;
    try {
      success = await saveGameTeams(selectedGameId, teams);
    } catch {
      success = false;
    } finally {
      setSaving(false);
    }
    if (!success) {
      setError("Nao foi possivel salvar os times.");
      return;
    }

    setError("");
    navigate("/teams", { state: { teams, gameId: selectedGameId } });
  }

  if (loading) {
    return (
      <div className="admin-draw">
        <div className="admin-draw__start">
          <p className="admin-draw__hint">
            Carregando jogadores para sorteio...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-draw">
      {demo && <p className="draw-demo-banner" role="status">Demonstração: jogadores fictícios. Sorteios e trocas ficam somente nesta tela.</p>}
      {!demo && <div className="admin-tab__select-wrap">
        <select
          className="admin-tab__select"
          value={selectedGameId}
          disabled={saving}
          onChange={(event) => setSelectedGameId(event.target.value)}
        >
          {games.map((game) => (
            <option key={game.id} value={game.id}>
              {game.date} - {game.time}
            </option>
          ))}
        </select>
      </div>}

      {!loadingPlayers && <section className="draw-overview" aria-label="Resumo do sorteio">
        <div><strong>{eligiblePlayers.length}</strong><span>jogadores</span></div>
        <div><strong>{teamCount}</strong><span>times previstos</span></div>
        <div><strong>{setterCount}</strong><span>levantadores</span></div>
      </section>}
      {!loadingPlayers && teamCount > 0 && setterCount < teamCount && <p className="draw-warning" role="status">Há {setterCount} {setterCount === 1 ? "levantador" : "levantadores"} para {teamCount} times. Algum time ficará sem levantador; combine um revezamento antes de jogar.</p>}
      {players.length > 21 && <p className="draw-warning">O sorteio considera os primeiros 21 jogadores da lista principal.</p>}
      {notice && <p className="draw-notice" role="status">{notice}</p>}

      {!teams ? (
        <div className="admin-draw__start">
          <p className="admin-draw__hint">
            {demo ? "Experimente o sorteio e as trocas com atletas fictícios." : "Monte os times com base na lista principal e nas posições preferidas."}
          </p>
          {error && <p className="admin-tab__restricted">{error}</p>}
          {loadingPlayers && (
            <p className="admin-draw__hint">Carregando inscritos do jogo...</p>
          )}
          <p className="admin-draw__hint">
            Jogadores na lista principal: {players.length}
          </p>
          <Button
            onClick={handleDraw}
            disabled={loadingPlayers || (!demo && !selectedGameId) || players.length < 12}
          >
            Sortear times
          </Button>
        </div>
      ) : (
        <>
          {selectedPlayer && (
            <p className="admin-draw__swap-hint">
              Selecione o jogador do outro time para trocar com{" "}
              <strong>
                {selectedPlayer.name} ({teams[swap.teamIndex].name})
              </strong>
              <Button size="sm" variant="secondary" onClick={() => { setSwap(null); setNotice(""); }}>Cancelar troca</Button>
            </p>
          )}

          <div className="admin-draw__teams">
            {teams.map((team, teamIndex) => (
              <div key={team.name} className="admin-draw__team">
                <div className="admin-draw__team-header">
                  <span className="admin-draw__team-name">{team.name}</span>
                  <span className="admin-draw__team-level">
                    Nível: {team.totalLevel.toFixed(1)} (média{" "}
                    {team.averageLevel.toFixed(2)})
                  </span>
                </div>
                <p className="draw-team-summary">{team.players.length} jogadores · {team.players.filter((player) => getPlayingPosition(player) === "setter").length} levantadores · média de nível {team.averageLevel.toFixed(2)}</p>
                {!team.players.some((player) => getPlayingPosition(player) === "setter") && <p className="draw-warning">Time sem levantador.</p>}
                <ul className="admin-draw__player-list">
                  {team.players.map((player) => {
                    const isSelected =
                      swap?.teamIndex === teamIndex &&
                      swap?.playerId === player.id;
                    return (
                      <li
                        key={player.id}
                        className={`admin-draw__player ${isSelected ? "admin-draw__player--selected" : ""}`}
                      >
                        <span className="admin-draw__player-name">
                          {player.name}
                          {player.nickname ? ` (${player.nickname})` : ""}
                          <span className="team-player-position">{getPlayingPositionLabel(player)}</span>
                        </span>
                        <span className="admin-draw__player-meta">
                          {(player.is_captain || player.is_setter) &&
                            renderRoleBadges(player)}
                          <span className="admin-draw__player-gender">
                            {player.gender === "F" ? "♀" : "♂"}
                          </span>
                          <button type="button" className="draw-swap-button" aria-pressed={isSelected}
                            aria-label={`${isSelected ? "Cancelar seleção de" : swap ? "Trocar com" : "Trocar jogador"} ${player.name}`}
                            disabled={saving || Boolean(swap && swap.teamIndex === teamIndex && !isSelected)}
                            onClick={() => handleSelectForSwap(teamIndex, player.id)}>
                            {isSelected ? "Selecionado" : swap ? "Trocar com este" : "Trocar jogador"}
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          <div className="admin-draw__actions">
            {error && <p className="admin-tab__restricted">{error}</p>}
            <Button size="sm" variant="secondary" onClick={handleDraw} disabled={saving}>
              Novo sorteio
            </Button>
            {!demo && <Button size="sm" variant="success" onClick={handleConfirm} disabled={saving || Boolean(swap)}>
              {saving ? "Salvando..." : "Confirmar times"}
            </Button>}
          </div>
        </>
      )}
    </div>
  );
}

export default AdminDraw;
