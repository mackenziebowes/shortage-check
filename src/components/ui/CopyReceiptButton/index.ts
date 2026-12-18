export {
  CopyReceiptButton,
  type CopyReceiptButtonProps,
} from "./CopyReceiptButton";

export const componentMeta = {
  name: "CopyReceiptButton",
  tier: "molecule",
  useWhen:
    "Copying the shareable receipt summary to the clipboard with success/failure feedback.",
  avoidWhen: "Any action that is not copying the receipt text.",
  example: '<CopyReceiptButton receipt={receiptText} variant="paper" />',
} as const;
