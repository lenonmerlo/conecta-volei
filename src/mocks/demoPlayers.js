const names = ["Ana", "Bruno", "Clara", "Diego", "Elisa", "Felipe", "Gabriela", "Hugo", "Isabela", "João", "Karina", "Lucas", "Marina", "Nicolas", "Olívia", "Pedro", "Rafaela", "Samuel", "Talita", "Vinícius", "Yasmin"];

export function createDemoPlayers(count = 21) {
  return names.slice(0, count).map((name, index) => ({
    id: `demo-player-${index + 1}`,
    name: `${name} (demo)`,
    gender: index % 2 ? "M" : "F",
    skillLevel: 2 + (index % 7) * 0.5,
    is_captain: index < 3,
    position: "all-around",
    favorite_position: index >= 3 && index < 6 ? "setter" : index % 5 === 0 ? "libero" : index % 2 ? "attacker" : "all-around",
    status: "active",
    type: "member",
  }));
}
