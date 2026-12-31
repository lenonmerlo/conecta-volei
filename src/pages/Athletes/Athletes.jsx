// Pagina publica de atletas do grupo

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  PLAYER_POSITIONS,
  PLAYER_POSITION_LABELS,
  PLAYER_STATUS,
} from "../../domain/constants";
import { getPublicPlayers } from "../../services/supabaseService.js";
import { getPlayingPosition, getPlayingPositionLabel } from "../../domain/playerPosition";
import "./Athletes.css";

function statusBadge(status) {
  const badges = {
    [PLAYER_STATUS.PENALIZED]: {
      label: "Penalizado",
      className: "athlete__badge--penalized",
    },
    [PLAYER_STATUS.SUSPENDED]: {
      label: "Suspenso",
      className: "athlete__badge--suspended",
    },
    [PLAYER_STATUS.INACTIVE]: {
      label: "Inativo",
      className: "athlete__badge--inactive",
    },
    [PLAYER_STATUS.BLOCKED]: {
      label: "Bloqueado",
      className: "athlete__badge--blocked",
    },
  };

  const badge = badges[status];
  if (!badge) return null;

  return (
    <span className={`athlete__badge ${badge.className}`}>{badge.label}</span>
  );
}

function positionBadges(player) {
  return (
    <span className="athletes__role-badges">
      {player.is_captain && (
        <span className="athletes__badge athletes__badge--captain">C</span>
      )}
      {getPlayingPosition(player) === "setter" && (
        <span className="athletes__badge athletes__badge--setter">L</span>
      )}
    </span>
  );
}

function Athletes() {
  const navigate = useNavigate();
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [positionFilter, setPositionFilter] = useState("all");

  useEffect(() => {
    async function fetchPlayers() {
      const data = await getPublicPlayers();
      setPlayers(data || []);
      setLoading(false);
    }
    fetchPlayers();
  }, []);

  const filtered = useMemo(() => {
    const term = search.toLowerCase();

    return players.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(term) ||
        (p.nickname && p.nickname.toLowerCase().includes(term));
      if (term && !matchesSearch) return false;

      if (
        positionFilter !== "all" &&
        getPlayingPosition(p) !== positionFilter
      ) {
        return false;
      }

      return true;
    });
  }, [players, search, positionFilter]);

  if (loading) {
    return (
      <div className="athletes">
        <p className="athletes__loading">Carregando atletas...</p>
      </div>
    );
  }

  return (
    <div className="athletes">
      <h2 className="athletes__title">Atletas</h2>

      <div className="athletes__search">
        <input
          placeholder="Buscar atleta..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="athletes__filters">
        <label className="athletes__filter-item">
          <span>Posição</span>
          <select
            value={positionFilter}
            onChange={(e) => setPositionFilter(e.target.value)}
          >
            <option value="all">Todas</option>
            {PLAYER_POSITIONS.map((position) => (
              <option key={position} value={position}>
                {PLAYER_POSITION_LABELS[position] || position}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="athletes__list">
        {filtered.map((p) => (
          <li
            key={p.id}
            className="athletes__item"
            onClick={() => navigate(`/athlete/${p.id}`)}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                navigate(`/athlete/${p.id}`);
              }
            }}
          >
            <div className="athletes__avatar">
              {p.avatar_url ? (
                <img
                  src={p.avatar_url}
                  alt={p.name}
                  className="athletes__avatar-img"
                  loading="lazy"
                />
              ) : (
                <span>{p.name.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="athletes__info">
              <span className="athletes__name-wrap">
                <span className="athletes__name">
                  {p.name}
                  {p.nickname ? ` (${p.nickname})` : ""}
                </span>
                <span className="athletes__position">
                  {getPlayingPositionLabel(p)}
                </span>
              </span>
              <span className="athletes__meta">
                {(p.is_captain || getPlayingPosition(p) === "setter") && positionBadges(p)}
                <span className="athletes__gender">
                  {p.gender === "F" ? "♀" : "♂"}
                </span>
              </span>
            </div>
            {statusBadge(p.status)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Athletes;
