import { useState } from "react";
import { useAuth } from "../../app/AuthContext";
import { PLAYER_POSITION_LABELS } from "../../domain/constants";
import { updatePlayerFavoritePosition } from "../../services/supabaseService.js";
import Button from "../Button/Button";
import "./FavoritePosition.css";

export default function FavoritePosition({ playerId }) {
  const { user, updateUser } = useAuth();
  const [position, setPosition] = useState(user?.favoritePosition || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  if (!user || user.id !== playerId) return null;

  async function handleSave() {
    setSaving(true);
    setMessage("");
    try {
      const result = await updatePlayerFavoritePosition(user.id, position);
      if (!result.success) {
        setMessage("Não foi possível salvar a posição favorita. Tente novamente.");
        return;
      }
      updateUser({ favoritePosition: position, favorite_position: position });
      setMessage("Posição favorita salva.");
    } catch {
      setMessage("Não foi possível salvar. Confira sua conexão.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="favorite-position">
      <label htmlFor="favorite-position">Minha posição favorita</label>
      <div className="favorite-position__controls">
        <select id="favorite-position" value={position} disabled={saving}
          onChange={(event) => { setPosition(event.target.value); setMessage(""); }}>
          <option value="" disabled>Escolha sua preferência</option>
          {["setter", "attacker", "libero", "all-around"].map((value) => (
            <option key={value} value={value}>{PLAYER_POSITION_LABELS[value]}</option>
          ))}
        </select>
        <Button size="sm" onClick={handleSave} disabled={saving || !position}>
          {saving ? "Salvando..." : "Salvar preferência"}
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
