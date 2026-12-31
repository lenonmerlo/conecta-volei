export function getCycleOpenAt(game) {
  if (!game?.date || !game?.day) return null;
  if (game.day !== "sunday") return null;

  const [year, month, day] = String(game.date)
    .split("T")[0]
    .split("-")
    .map((value) => Number.parseInt(value, 10));

  if (!year || !month || !day) return null;

  const gameDate = new Date(year, month - 1, day, 0, 0, 0, 0);
  gameDate.setDate(gameDate.getDate() - 3);
  gameDate.setHours(19, 0, 0, 0);

  return gameDate;
}

export function isRegistrationInCurrentCycle(registration, game) {
  const openAt = getCycleOpenAt(game);
  if (!openAt) return true;

  const registeredAt = new Date(registration?.registered_at);
  if (Number.isNaN(registeredAt.getTime())) return false;

  return registeredAt.getTime() >= openAt.getTime();
}

export function getGuestMigrationOpenAt(game) {
  if (!game?.date) return null;

  const [year, month, day] = String(game.date)
    .slice(0, 10)
    .split("-")
    .map(Number);

  if (!year || !month || !day) return null;

  // 06h de domingo em São Paulo corresponde a 09h UTC (UTC-3).
  const migrationOpenAt = new Date(
    Date.UTC(year, month - 1, day, 9, 0, 0, 0),
  );

  return migrationOpenAt;
}

export function isGuestMigrationWindowOpen(game, now = new Date()) {
  const migrationOpenAt = getGuestMigrationOpenAt(game);

  if (!migrationOpenAt) return false;

  return now.getTime() >= migrationOpenAt.getTime();
}

export function isGuestRegistration(registration) {
  return !registration?.player_id || registration?.player?.type === "guest";
}

export function canReleaseGuest(game, registration, now = new Date()) {
  return registration?.guest_approval_status === "approved" &&
    isGuestMigrationWindowOpen(game, now);
}

export function getWaitlistPriority(registration) {
  if (registration?.slot !== "waitlist") return 0;
  if (isGuestRegistration(registration)) return 2;
  return registration?.player?.status === "penalized" ? 1 : 0;
}

export function canPromotePenalizedMember(game, now = new Date()) {
  if (game?.day !== "sunday") return false;
  const sundayMorning = getGuestMigrationOpenAt(game);
  return Boolean(sundayMorning && now.getTime() >= sundayMorning.getTime() - 30 * 60 * 60 * 1000);
}

export function resolveJoinSlot({
  game,
  isGuest,
  isPenalized,
  hasMainSpot,
  guestApproved = false,
  now = new Date(),
}) {

  if (isGuest) {
    if (!guestApproved || !isGuestMigrationWindowOpen(game, now)) return "guests";
    return hasMainSpot ? "main" : "waitlist";
  }
  if (isPenalized) {
    return "waitlist";
  }

  return hasMainSpot ? "main" : "waitlist";
}
