import clsx from "clsx";
import type { ReactNode } from "react";

import styles from "./Button.module.css";

interface ButtonProps {
  readonly children: ReactNode;
  readonly onClick?: () => void;
  readonly type?: "button" | "submit";
  readonly variant?: "primary" | "secondary";
  readonly loading?: boolean;
  readonly disabled?: boolean;
}

export function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  loading = false,
  disabled = false,
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        styles.button,
        variant === "primary" ? styles.primary : styles.secondary,
      )}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {children}
    </button>
  );
}
