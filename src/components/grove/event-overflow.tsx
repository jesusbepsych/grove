import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { useEscape } from "./ui";

export type OverflowEvent = {
  id: string;
  title: string;
  startLabel: string;
  endLabel: string;
  color: string;
  ink: string;
};

export function EventOverflowChip({
  count,
  events,
  className,
  style,
  inline = false,
}: {
  count: number;
  events: OverflowEvent[];
  className?: string;
  style?: CSSProperties;
  inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [coords, setCoords] = useState({ top: 0, left: 0, ready: false });

  useEscape(open, () => setOpen(false));

  useLayoutEffect(() => {
    if (!open || !buttonRef.current || !panelRef.current) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      const panel = panelRef.current?.getBoundingClientRect();
      if (!rect || !panel) return;
      const width = panel.width || 240;
      const height = panel.height || 180;
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const below = rect.bottom + 6;
      const top =
        below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below;
      setCoords({ top, left, ready: true });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={cn(
          "week-event flex items-center justify-center rounded-md bg-paper px-1 text-[11px] font-medium text-teal-deep shadow-card",
          inline ? "relative" : "absolute z-30",
          className,
        )}
        style={style}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={panelId}
        aria-label={`${count} more overlapping event${count === 1 ? "" : "s"}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => {
            if (value) setCoords({ top: 0, left: 0, ready: false });
            return !value;
          });
        }}
      >
        +{count} more
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="More overlapping events"
              tabIndex={-1}
              className="fixed z-50 w-60 rounded-2xl bg-paper p-2 shadow-card outline-none"
              style={{ top: coords.top, left: coords.left, visibility: coords.ready ? "visible" : "hidden" }}
            >
              <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-mute uppercase">Also at this time</p>
              <ul className="max-h-52 space-y-1 overflow-y-auto">
                {events.map((item) => (
                  <li key={item.id}>
                    <div
                      className="rounded-xl px-2 py-1.5 text-left text-[11px]"
                      style={{ backgroundColor: item.color, color: item.ink }}
                    >
                      <span className="block truncate font-medium">{item.title}</span>
                      {item.startLabel ? (
                        <span className="block truncate text-[11px] opacity-80">
                          {item.endLabel ? `${item.startLabel}–${item.endLabel}` : item.startLabel}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
