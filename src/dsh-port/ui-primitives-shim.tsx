/**
 * Standalone shim for `@deepseek-ai/dsh-client-ui-primitives/client`.
 *
 * The real Harness client only consumes two primitives from this module:
 *   - Tooltip (label / shortcutKeys / side / delayMs / portal / children)
 *   - Button  (size / className / aria-* / onClick / children)
 *
 * Both are re-implemented with native elements so the ported Day Planner UI
 * keeps working outside Harness. Tooltip renders no wrapper at all (it clones
 * the child and adds a native `title`) which keeps the original layout intact.
 */
import { cloneElement, isValidElement, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from "react";

export interface TooltipProps {
  label?: ReactNode;
  shortcutKeys?: readonly string[];
  side?: "top" | "bottom" | "left" | "right";
  delayMs?: number;
  portal?: boolean;
  disabled?: boolean;
  children?: ReactElement | ReactNode;
}

export function Tooltip({ label, shortcutKeys, disabled, children }: TooltipProps) {
  if (!isValidElement(children)) return <>{children}</>;
  if (disabled || label === undefined || label === null || label === "") return children;
  const text = [String(label), ...(shortcutKeys ?? [])].filter(Boolean).join("  ");
  const child = children as ReactElement<Record<string, unknown>>;
  const existing = typeof child.props.title === "string" ? child.props.title : undefined;
  return cloneElement(child, {
    title: existing ?? text,
    "data-dp-tip": text,
  });
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "secondary" | "ghost" | "outline" | "danger";
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({ size, variant, loading, icon, children, className, ...rest }: ButtonProps) {
  return (
    <button type="button" className={className} data-size={size} data-variant={variant} aria-busy={loading || undefined} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export default { Tooltip, Button };
