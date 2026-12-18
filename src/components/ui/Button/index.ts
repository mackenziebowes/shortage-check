export { Button, type ButtonProps, type ButtonVariant } from "./Button";

export const componentMeta = {
  name: "Button",
  tier: "atom",
  useWhen:
    "A user action or navigation link needs a clear, tactile press target (primary, ghost, paper, small).",
  avoidWhen:
    "Selecting one option from a small mutually exclusive set (use SegmentedToggle) or plain prose links.",
  example:
    '<Button variant="primary" onClick={copyReceipt}>Copy the receipt</Button>',
} as const;
