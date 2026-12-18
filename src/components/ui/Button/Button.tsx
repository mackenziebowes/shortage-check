import { Button as UiButton } from "@ui-sdk/react/button";
import type * as React from "react";

export type ButtonVariant = "primary" | "ghost" | "paper" | "small";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "button button--primary",
  ghost: "button button--ghost",
  paper: "button button--paper",
  small: "button button--small",
};

export interface ButtonProps
  extends Omit<React.ComponentProps<typeof UiButton>, "className"> {
  variant?: ButtonVariant;
  className?: string;
}

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const classes = `${VARIANT_CLASS[variant]} ${className}`.trim();
  return (
    <UiButton className={classes} {...props}>
      {children}
    </UiButton>
  );
}
