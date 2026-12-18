import { Button as UiButton } from "@ui-sdk/react/button";
import { useEffect, useId, useRef, useState } from "react";
import { copyText } from "@/lib/receipt";
import { Button } from "../Button";

export interface CopyReceiptButtonProps {
  receipt: string;
  variant?: "text" | "paper";
  className?: string;
}

type CopyState = "idle" | "copied" | "failed";

export function CopyReceiptButton({
  receipt,
  variant = "paper",
  className = "",
}: CopyReceiptButtonProps) {
  const [state, setState] = useState<CopyState>("idle");
  const [dialogOpen, setDialogOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dialogId = useId();
  const textareaId = useId();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open && typeof dialog.showModal === "function") {
      dialog.showModal();
      textareaRef.current?.focus();
      textareaRef.current?.select();
    } else if (!dialogOpen && dialog.open) {
      dialog.close();
    }
  }, [dialogOpen]);

  async function handleCopy() {
    const ok = await copyText(receipt);
    setState(ok ? "copied" : "failed");
    if (!ok) setDialogOpen(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setState("idle"), 2400);
  }

  const label =
    state === "copied"
      ? "Copied ✓"
      : state === "failed"
        ? "Could not copy — try again"
        : "Copy the receipt";

  return (
    <>
      {variant === "text" ? (
        <UiButton
          type="button"
          className={`text-button${state === "copied" ? " is-copied" : ""} ${className}`.trim()}
          onClick={handleCopy}
        >
          {label}
        </UiButton>
      ) : (
        <Button
          type="button"
          variant="paper"
          className={className}
          onClick={handleCopy}
          aria-describedby={`${dialogId}-status`}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="3" y="2" width="10" height="12" rx="1.5" />
            <path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" />
          </svg>
          {label}
        </Button>
      )}
      <p
        className="sr-only"
        id={`${dialogId}-status`}
        role="status"
        aria-live="polite"
      >
        {state === "copied"
          ? "Receipt copied to the clipboard."
          : state === "failed"
            ? "Could not copy. The receipt text is open so you can copy it manually."
            : ""}
      </p>
      <dialog
        ref={dialogRef}
        className="receipt-dialog"
        aria-labelledby={`${dialogId}-title`}
        onClose={() => setDialogOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setDialogOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDialogOpen(false);
        }}
      >
        <h2 id={`${dialogId}-title`}>Copy the receipt</h2>
        <label htmlFor={textareaId}>Select the text below and copy it.</label>
        <textarea
          id={textareaId}
          ref={textareaRef}
          readOnly
          value={receipt}
          rows={10}
        />
        <div className="receipt-dialog-actions">
          <Button
            type="button"
            variant="primary"
            onClick={() => setDialogOpen(false)}
          >
            Close
          </Button>
        </div>
      </dialog>
    </>
  );
}
