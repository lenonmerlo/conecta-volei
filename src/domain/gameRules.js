import {
  GAME_DAYS,
  MAX_PLAYERS,
  PLAYER_STATUS,
  PLAYER_TYPE,
} from "./constants";

export function hasSpotAvailable(currentCount) {
  return currentCount < MAX_PLAYERS;
}

function parseGameDate(value) {
  const normalized = String(value || "").split("T")[0];
  if (!normalized) return null;

  const [year, month, day] = normalized
    .split("-")
    .map((item) => Number.parseInt(item, 10));

  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function isListOpenForSpecificGame(game, now = new Date()) {
  if (!game?.day) return false;
  if (game.force_open === true) return true;

  const gameDate = parseGameDate(game.date);
  if (!gameDate) return isListOpen(game.day, now);

  if (game.day === GAME_DAYS.SUNDAY) {
    const openAt = new Date(gameDate);
    openAt.setDate(openAt.getDate() - 3);
    openAt.setHours(19, 0, 0, 0);

    const closeAt = new Date(gameDate);
    closeAt.setDate(closeAt.getDate() + 1);
    closeAt.setHours(0, 0, 0, 0);

    return now >= openAt && now < closeAt;
  }

  return false;
}

// Verifica se a lista de um jogo esta aberta agora
export function isListOpen(gameOrDay, now = new Date()) {
  if (gameOrDay && typeof gameOrDay === "object") {
    return isListOpenForSpecificGame(gameOrDay, now);
  }

  const gameDay = gameOrDay;
  const day = now.getDay(); // 0=dom, 1=seg, 2=ter, 3=qua, 4=qui, 5=sex, 6=sab
  const hour = now.getHours();

  if (gameDay === GAME_DAYS.SUNDAY) {
    // Abre quinta as 19h, fecha no domingo a meia-noite
    if (day === 4 && hour >= 19) return true; // quinta apos 19h
    if (day === 5) return true; // sexta
    if (day === 6) return true; // sabado
    if (day === 0) return true; // domingo
    return false;
  }

  return false;
}

export function isMemberPriorityWindow() {
  return true;
}

export function isGuestAllowedInMainList(date, approved = false) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return approved && parts.find((part) => part.type === "weekday")?.value === "Sun" && Number(parts.find((part) => part.type === "hour")?.value) >= 6;
}

// Votacao do melhor do jogo: abre domingo as 12h e fecha domingo as 18h
export function isVotingOpen(game, now = new Date()) {
  if (game?.day !== GAME_DAYS.SUNDAY) return false;

  const gameDate = parseGameDate(game.date);
  if (!gameDate) return false;

  const openAt = new Date(gameDate);
  openAt.setHours(12, 0, 0, 0);

  const closeAt = new Date(gameDate);
  closeAt.setHours(18, 0, 0, 0);

  return now >= openAt && now < closeAt;
}

export function getSundayPriority(player, date) {
  if (player.type === PLAYER_TYPE.MEMBER) {
    return player.status === PLAYER_STATUS.PENALIZED ? 2 : 1;
  }

  if (player.type === PLAYER_TYPE.GUEST) {
    return isGuestAllowedInMainList(date, player.guest_approval_status === "approved") ? 3 : 4;
  }

  return 3;
}

export function canJoinSundayList(player) {
  if (player.status === PLAYER_STATUS.BLOCKED) return false;
  return true;
}

