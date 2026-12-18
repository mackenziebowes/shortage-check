export { SiteHeader, type SiteHeaderProps } from "./SiteHeader";

export const componentMeta = {
  name: "SiteHeader",
  tier: "section",
  useWhen:
    "Persistent site navigation, mobile section menu, update status and scrollspy.",
  avoidWhen: "Content sections without global navigation.",
  example:
    '<SiteHeader client:idle generatedLabel="18 Dec 2026" generatedDay="18 Dec" />',
} as const;
