// Aba de níveis técnicos — exclusivo para super admin

import { useEffect, useMemo, useState } from "react";
import {
  PLAYER_POSITIONS,
  PLAYER_POSITION_LABELS,
  SKILL_LEVELS,
} from "../../../domain/constants";
import {
  getGameRegistrations,
  getGames,
  updateGuestLevel,
  updatePlayerLevel,
  updatePlayerPosition,
} from "../../../services/supabaseService.js";
import "./AdminTabs.css";

const POSITION_OPTIONS = PLAYER_POSITIONS;

function AdminLevels({ players, loadingPlayers, onRefreshPlayers }) {
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");
  const [positionFilter, setPositionFilter] = useState("all");
  const [games, setGames] = useState([]);
  const [selectedGameId, setSelectedGameId] = useState("");
  const [gameGuests, setGameGuests] = useState([]);
  const [loadingGuests, setLoadingGuests] = useState(true);

  function normalizeSearch(value) {
    return (value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  const filteredPlayers = useMemo(() => {
    const searchValue = normalizeSearch(search);

    return players.filter((player) => {
      if (searchValue) {
        const name = normalizeSearch(player.name);
        const nickname = normalizeSearch(player.nickname || "");
        if (!name.includes(searchValue) && !nickname.includes(searchValue)) {
          return false;
        }
      }

      if (
        levelFilter !== "all" &&
        Number(player.skill_level) !== Number(levelFilter)
      ) {
        return false;
      }

      if (
        positionFilter !== "all" &&
        (player.position || "all-around") !== positionFilter
      ) {
        return false;
      }

      return true;
    });
  }, [players, search, levelFilter, positionFilter]);

  useEffect(() => {
    let active = true;

    const timeoutId = setTimeout(async () => {
      const data = await getGames();
      if (!active) return;

      const normalizedGames = (data || []).map((game) => ({
        id: game.id,
        date: game.date,
        time: game.time,
      }));

      setGames(normalizedGames);
      setSelectedGameId((prev) => prev || normalizedGames[0]?.id || "");
    }, 0);

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timeoutId = setTimeout(async () => {
      if (!selectedGameId) {
        if (!active) return;
        setGameGuests([]);
        setLoadingGuests(false);
        return;
      }

      setLoadingGuests(true);
      const registrations = await getGameRegistrations(selectedGameId);
      if (!active) return;

      const guests = (registrations || [])
        .filter((registration) => registration.guest_id && registration.guest)
        .map((registration) => ({
          registrationId: registration.id,
          guestId: registration.guest.id,
          name: registration.guest.name,
          gender: registration.guest.gender,
          slot: registration.slot || "main",
          skillLevel: Number(registration.guest.skill_level ?? 3),
        }))
        .filter(
          (guest, index, list) =>
            list.findIndex((item) => item.guestId === guest.guestId) === index,
        );

      setGameGuests(guests);
      setLoadingGuests(false);
    }, 0);

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [selectedGameId]);

  async function updateLevel(id, level) {
    const parsedLevel = parseFloat(level);
    const success = await updatePlayerLevel(id, parsedLevel);

    if (!success) {
      setError("Nao foi possivel atualizar o nivel tecnico.");
      return;
    }

    setError("");
    await onRefreshPlayers({ silent: true });
  }

  async function updatePosition(id, nextValues) {
    const success = await updatePlayerPosition(id, nextValues);

    if (!success) {
      setError("Nao foi possivel atualizar as posicoes do jogador.");
      return;
    }

    setError("");
    await onRefreshPlayers({ silent: true });
  }

  function handleCaptainChange(player, checked) {
    updatePosition(player.id, {
      is_captain: checked,
      is_setter: Boolean(player.is_setter),
      position: player.position || "all-around",
    });
  }

  function handlePositionChange(player, position) {
    updatePosition(player.id, {
      is_captain: Boolean(player.is_captain),
      is_setter: Boolean(player.is_setter),
      position,
    });
  }

  async function handleGuestLevelChange(guestId, level) {
    const parsedLevel = parseFloat(level);
    const success = await updateGuestLevel(guestId, parsedLevel);

    if (!success) {
      setError("Nao foi possivel atualizar o nivel do convidado.");
      return;
    }

    setError("");
    setGameGuests((prev) =>
      prev.map((guest) =>
        guest.guestId === guestId
          ? { ...guest, skillLevel: parsedLevel }
          : guest,
      ),
    );
  }

  if (loadingPlayers) {
    return (
      <div className="admin-tab">
        <p className="admin-tab__restricted">Carregando niveis...</p>
      </div>
    );
  }

  return (
    <div className="admin-tab">
      {error && <p className="admin-tab__restricted">{error}</p>}

      <div className="admin-tab__search-wrap">
        <input
          type="search"
          className="admin-tab__search-input"
          placeholder="Buscar jogador por nome"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Buscar jogador por nome"
        />
      </div>

      <div className="admin-tab__filters">
        <label className="admin-tab__filter-item">
          <span>Nivel</span>
          <select
            className="admin-tab__select"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
          >
            <option value="all">Todos</option>
            {SKILL_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>

        <label className="admin-tab__filter-item">
          <span>Posicao</span>
          <select
            className="admin-tab__select"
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

      {filteredPlayers.length === 0 && (
        <p className="admin-tab__restricted">Nenhum jogador encontrado.</p>
      )}

      <ul className="admin-tab__list">
        {filteredPlayers.map((p) => (
          <li key={p.id} className="admin-tab__item admin-tab__item--level">
            <div className="admin-tab__info admin-tab__info--level">
              <span className="admin-tab__name">
                {p.name}
                {p.nickname ? ` (${p.nickname})` : ""}
              </span>
              <select
                className="admin-tab__select admin-tab__select--level"
                value={p.skill_level ?? p.skillLevel ?? SKILL_LEVELS[0]}
                onChange={(e) => updateLevel(p.id, e.target.value)}
              >
                {SKILL_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-tab__level-grid">
              <div className="admin-tab__level-section">
                <div className="admin-tab__check-grid">
                  <label
                    className={`admin-tab__check-label${
                      p.is_captain ? " admin-tab__check-label--active" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(p.is_captain)}
                      onChange={(e) => handleCaptainChange(p, e.target.checked)}
                    />
                    Capitão
                  </label>

                </div>
              </div>

              <div className="admin-tab__level-section">
                <span className="admin-tab__section-label">Posição</span>
                <select
                  className="admin-tab__select admin-tab__select--position"
                  value={p.position || "all-around"}
                  onChange={(e) => handlePositionChange(p, e.target.value)}
                >
                  {POSITION_OPTIONS.map((position) => (
                    <option key={position} value={position}>
                      {PLAYER_POSITION_LABELS[position] || position}
                    </option>
                  ))}
                </select>
              </div>

            </div>
          </li>
        ))}
      </ul>

      <div className="admin-tab__guest-levels">
        <h3 className="admin-tab__guest-levels-title">Convidados por jogo</h3>

        <div className="admin-tab__select-wrap">
          <select
            className="admin-tab__select"
            value={selectedGameId}
            onChange={(e) => setSelectedGameId(e.target.value)}
          >
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.date} - {game.time}
              </option>
            ))}
          </select>
        </div>

        {loadingGuests && (
          <p className="admin-tab__restricted">Carregando convidados...</p>
        )}

        {!loadingGuests && gameGuests.length === 0 && (
          <p className="admin-tab__restricted">Nenhum convidado inscrito.</p>
        )}

        {!loadingGuests && gameGuests.length > 0 && (
          <ul className="admin-tab__list">
            {gameGuests.map((guest) => (
              <li key={guest.guestId} className="admin-tab__item">
                <div className="admin-tab__info admin-tab__info--level">
                  <span className="admin-tab__name">
                    {guest.name} ({guest.gender || "N/A"})
                  </span>
                  <span className="admin-tab__type">Slot: {guest.slot}</span>
                  <select
                    className="admin-tab__select admin-tab__select--level"
                    value={guest.skillLevel}
                    onChange={(e) =>
                      handleGuestLevelChange(guest.guestId, e.target.value)
                    }
                  >
                    {SKILL_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default AdminLevels;
