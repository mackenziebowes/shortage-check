export {
  type SegmentedOption,
  SegmentedToggle,
  type SegmentedToggleProps,
} from "./SegmentedToggle";

export const componentMeta = {
  name: "SegmentedToggle",
  tier: "molecule",
  useWhen:
    "Switching between 2–3 mutually exclusive views such as 12-month average vs latest month.",
  avoidWhen: "Choosing among five or more values, or navigating between pages.",
  example:
    '<SegmentedToggle value={mode} options={modeOptions} onChange={setMode} ariaLabel="Time basis" />',
} as const;
