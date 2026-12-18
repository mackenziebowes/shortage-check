export {
  ProvinceExplorer,
  type ProvinceExplorerProps,
} from "./ProvinceExplorer";

export const componentMeta = {
  name: "ProvinceExplorer",
  tier: "section",
  useWhen:
    "Comparing unemployed people per open job, official unemployment, R8 and vacancy rates across provinces.",
  avoidWhen: "A single province card or a static ranking without selection.",
  example:
    '<ProvinceExplorer client:idle provinces={provinceModels} initialGeo="Canada" />',
} as const;
