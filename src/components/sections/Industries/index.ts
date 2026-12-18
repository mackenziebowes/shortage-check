export {
  IndustryExplorer,
  type IndustryExplorerProps,
} from "./IndustryExplorer";

export const componentMeta = {
  name: "IndustryExplorer",
  tier: "section",
  useWhen:
    "Comparing job vacancy rates by industry and inspecting open jobs and offered wages.",
  avoidWhen: "A single industry callout or a static table without selection.",
  example:
    '<IndustryExplorer client:idle model={industryModel} quarter="Q3 2026" />',
} as const;
