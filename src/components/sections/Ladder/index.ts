export { LadderExplorer, type LadderExplorerProps } from "./LadderExplorer";

export const componentMeta = {
  name: "LadderExplorer",
  tier: "section",
  useWhen:
    "Exploring the eight supplementary unemployment rates R1–R8 and their relationship to R4.",
  avoidWhen: "A static definition list with no selection state.",
  example:
    '<LadderExplorer client:idle rates={rates} ratesMonthShort="Nov 2026" scoreboardR4={6.4} lfsMonthShort="Nov 2026" />',
} as const;
