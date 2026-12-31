import { PLAYER_POSITIONS, PLAYER_POSITION_LABELS } from "./constants";

export function getPlayingPosition(player) {
  const favorite = player?.favorite_position ?? player?.favoritePosition;
  if (PLAYER_POSITIONS.includes(favorite)) return favorite;
  return PLAYER_POSITIONS.includes(player?.position) ? player.position : "all-around";
}

export function getPlayingPositionLabel(player) {
  return PLAYER_POSITION_LABELS[getPlayingPosition(player)];
}
