import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { courierPose, type MailAccount, type MailPersona } from "@/lib/grove/mail";
import {
  createMailScene,
  settleMailScene,
  stepMailScene,
  type CourierActor,
} from "@/lib/grove/mail-roam";
import { MailCourier } from "./mail-couriers";
import { MailNeighborhood } from "./mail-neighborhood";

const SHORT_LABEL: Record<MailPersona, string> = {
  everyday: "Everyday",
  scholar: "Scholar",
  studio: "Studio",
};

export function MailStage({
  accounts,
  selectedEmail,
  unreadFor,
  speechFor,
  onSelect,
}: {
  accounts: MailAccount[];
  selectedEmail: string | null;
  unreadFor: (email: string) => number;
  speechFor: (email: string) => string;
  onSelect: (email: string) => void;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const courierKey = accounts.map((account) => `${account.email}:${account.persona}`).join("|");
  const unreadKey = accounts.map((account) => `${account.email}:${unreadFor(account.email)}`).join("|");
  const couriers = useMemo(
    () =>
      courierKey
        .split("|")
        .filter(Boolean)
        .map((entry) => {
          const [id, persona] = entry.split(":");
          return { id: id ?? "", persona: (persona as MailPersona) ?? "everyday" };
        }),
    [courierKey],
  );
  const [actors, setActors] = useState<CourierActor[]>(() => createMailScene(couriers));
  const actorsRef = useRef(actors);
  const inputRef = useRef({
    unreadById: unreadMap(accounts, unreadFor),
    selectedId: selectedEmail,
    reducedMotion,
  });

  inputRef.current = {
    unreadById: unreadMap(accounts, unreadFor),
    selectedId: selectedEmail,
    reducedMotion,
  };

  useEffect(() => {
    const seeded = createMailScene(couriers);
    actorsRef.current = seeded;
    setActors(seeded);
  }, [couriers]);

  useEffect(() => {
    if (!reducedMotion) return;
    const settled = settleMailScene(actorsRef.current, inputRef.current, performance.now());
    actorsRef.current = settled;
    setActors(settled);
  }, [reducedMotion, selectedEmail, unreadKey]);

  useEffect(() => {
    if (reducedMotion) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = stepMailScene(actorsRef.current, now - last, now, inputRef.current);
      last = now;
      actorsRef.current = next;
      setActors(next);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [reducedMotion]);

  return (
    <div className="mail-stage" data-mail-stage="true" data-mail-scene="neighborhood">
      <div className="mail-stage-bg">
        <MailNeighborhood />
      </div>
      {actors.map((actor) => {
        const account = accounts.find((item) => item.email === actor.id);
        if (!account) return null;
        const unread = unreadFor(account.email);
        const selected = selectedEmail === account.email;
        const pose = actor.mode === "wave" ? "wave" : courierPose(unread, selected);
        const walking = !reducedMotion && (actor.mode === "roam" || actor.mode === "to-rest");
        const speech = speechFor(account.email);
        return (
          <button
            key={account.email}
            type="button"
            className={cn("mail-courier-actor group", selected && "is-selected")}
            style={{
              left: `${actor.x}%`,
              top: `${actor.y}%`,
              zIndex: selected ? 8 : Math.round(actor.y),
            }}
            aria-pressed={selected}
            aria-expanded={selected}
            aria-label={`${account.label}, ${speech}`}
            data-mail-courier={account.persona}
            data-pose={pose}
            data-mode={actor.mode}
            data-facing={actor.facing === 1 ? "right" : "left"}
            data-unread={unread}
            data-walking={walking ? "true" : "false"}
            onClick={() => onSelect(account.email)}
          >
            {selected ? <span className="mail-halo" aria-hidden="true" /> : null}
            {actor.mode === "wave" ? (
              <span className="mail-greeting" data-mail-greeting="true">
                hey!
              </span>
            ) : null}
            <span className="mail-speech pointer-events-none">{speech}</span>
            <MailCourier
              persona={account.persona}
              pose={pose === "sleep" && actor.mode !== "sleep" ? "idle" : pose}
              unreadCount={unread}
              facing={actor.facing}
              walking={walking}
              className="mail-courier-figure"
              label=""
            />
            <span className="mail-courier-pill">
              <span>{SHORT_LABEL[account.persona]}</span>
              {unread > 0 ? (
                <span className="mail-unread-badge" data-unread-badge="true">
                  {unread}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function unreadMap(accounts: MailAccount[], unreadFor: (email: string) => number): Record<string, number> {
  return Object.fromEntries(accounts.map((account) => [account.email, unreadFor(account.email)]));
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return reduced;
}
