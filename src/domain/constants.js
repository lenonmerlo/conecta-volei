export const MAX_PLAYERS = 21;
export const PLAYERS_PER_TEAM = 7;
export const TOTAL_TEAMS = 3;

export const GAME_DAYS = {
  SUNDAY: "sunday",
};

export const MEMBER_PRIORITY_WINDOW = {
  endsDay: "friday",
  endsHour: 23,
  endsMinute: 59,
};

export const LATE_WITHDRAWAL_WINDOW = {
  day: "saturday",
  startHour: 18,
  endHour: 19,
};

export const ABSENCE_REFERENCE_SUNDAYS = 8;

export const MAX_LATENESS_MINUTES = 30;

export const PLAYER_STATUS = {
  ACTIVE: "active",
  pending: "pending",
  INACTIVE: "inactive",
  PENALIZED: "penalized",
  SUSPENDED: "suspended",
  BLOCKED: "blocked",
};

export const PLAYER_TYPE = {
  MEMBER: "member",
  GUEST: "guest",
};

export const SKILL_LEVELS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export const PLAYER_POSITIONS = ["all-around", "attacker", "setter", "libero"];

export const PLAYER_POSITION_LABELS = {
  "all-around": "Qualquer posição",
  attacker: "Atacante",
  setter: "Levantador",
  libero: "Líbero",
};

export const SPECIAL_BADGE_FIELDS = [
  { key: "monsterBlock", field: "badge_monster_block", label: "Monster Block" },
  { key: "superSpike", field: "badge_super_spike", label: "Super Spike" },
  { key: "guardian", field: "badge_guardian", label: "Guardian" },
  { key: "mvp", field: "badge_mvp", label: "MVP" },
  { key: "maestro", field: "badge_maestro", label: "Maestro" },
  { key: "superAce", field: "badge_super_ace", label: "Super Ace" },
];

export const VOTE_CATEGORIES = [
  { key: "mvp", label: "MVP", icon: "🏆" },
  {
    key: "mvp_female",
    label: "MVP Feminina",
    icon: "🏆",
    candidateGender: "F",
  },
  { key: "best_attack", label: "Melhor Ataque", icon: "⚡" },
  { key: "best_block", label: "Melhor Bloqueio", icon: "🛡️" },
  { key: "best_serve", label: "Melhor Saque", icon: "🎯" },
  { key: "best_setting", label: "Melhor Levantamento", icon: "🤝" },
  { key: "best_defense", label: "Melhor Defesa", icon: "🤿" },
];
