import { CURRENT_RULES_VERSION } from "./rulesVersion";
import { RULE_SECTIONS } from "../pages/Rules/rulesContent";

// Preserve published entries when adding a version, so returning members see
// every change since their last acceptance. Text is a snapshot of that version.
const RULE_UPDATES = [
  {
    version: "2026-12-31",
    sections: RULE_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        ["1.2.", "1.3.", "1.5.", "1.6.", "3.3.", "4.1."].some((number) => item.startsWith(`${number} `)),
      ),
    })).filter((section) => section.items.length),
  },
];

export function getRulesUpdates(acceptedVersion) {
  // The first version tracked in the change history follows this baseline.
  // Older/unknown acceptances need the full text rather than an incomplete diff.
  if (!acceptedVersion || acceptedVersion < "2026-09-20" || acceptedVersion > CURRENT_RULES_VERSION) {
    return RULE_SECTIONS;
  }
  return RULE_UPDATES.filter((update) =>
    update.version > acceptedVersion && update.version <= CURRENT_RULES_VERSION,
  ).flatMap((update) => update.sections);
}
