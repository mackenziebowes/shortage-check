export { LiveStatus } from "./LiveStatus";

export const componentMeta = {
  name: "LiveStatus",
  tier: "atom",
  useWhen:
    "Announcing chart, selector, or copy results to assistive tech without changing the visual layout.",
  avoidWhen: "Visible status messages that should occupy page space.",
  example:
    '<LiveStatus id="rate-status" message="R8, The broadest measure: 8.9 percent." />',
} as const;
