import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet" | "ghost" | "danger";
}) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition duration-150 ease-out active:not-disabled:scale-[0.96] disabled:opacity-40",
        variant === "primary" && "bg-teal text-paper hover:bg-teal-deep",
        variant === "quiet" && "bg-paper text-ink shadow-card hover:shadow-card-hover",
        variant === "ghost" && "bg-transparent text-ink hover:bg-mist",
        variant === "danger" && "bg-sand text-clay hover:bg-clay hover:text-paper",
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm text-mute">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export const fieldClass =
  "h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink outline-none focus-visible:border-teal";

const escapeStack: Array<() => void> = [];

export function useEscape(active: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!active) return;
    const close = () => closeRef.current();
    escapeStack.push(close);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (escapeStack[escapeStack.length - 1] !== close) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      const index = escapeStack.lastIndexOf(close);
      if (index >= 0) escapeStack.splice(index, 1);
      window.removeEventListener("keydown", onKey);
    };
  }, [active]);
}
