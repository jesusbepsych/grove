import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { courierPose, type MailAccount, type MailPersona } from "@/lib/grove/mail";
import {
  HOUSE_UNREAD_BADGE_ANCHOR,
  formatHouseUnreadBadge,
  houseUnreadBadgeLabel,
  houseUnreadBadgeVisible,
} from "@/lib/grove/mail-house-badge";
import {
  COTTAGES,
  createMailScene,
  settleMailScene,
  stepMailScene,
  type CourierActor,
  type MailScene,
} from "@/lib/grove/mail-roam";
import { LaneSignpost } from "./lane-signpost";
import { MailCourier } from "./mail-couriers";
import { MailNeighborhood } from "./mail-neighborhood";

const SHORT_LABEL: Record<MailPersona, string> = {
  everyday: "Everyday",
  scholar: "Scholar",
  studio: "Studio",
};

const COTTAGE_HIT: Record<MailPersona, { left: string; top: string; width: string; height: string }> = {
  everyday: { left: "6.8%", top: "18%", width: "14%", height: "24%" },
  scholar: { left: "42.4%", top: "14%", width: "15.5%", height: "26%" },
  studio: { left: "78%", top: "18.5%", width: "14.5%", height: "23.5%" },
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
  const [scene, setScene] = useState<MailScene>(() => createMailScene(couriers));
  const sceneRef = useRef(scene);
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
    sceneRef.current = seeded;
    setScene(seeded);
  }, [couriers]);

  useEffect(() => {
    if (!reducedMotion) return;
    const settled = settleMailScene(sceneRef.current, inputRef.current, performance.now());
    sceneRef.current = settled;
    setScene(settled);
  }, [reducedMotion, selectedEmail, unreadKey]);

  useEffect(() => {
    if (reducedMotion) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = stepMailScene(sceneRef.current, now - last, now, inputRef.current);
      last = now;
      sceneRef.current = next;
      setScene(next);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [reducedMotion]);

  const actors = scene.actors;

  return (
    <div className="mail-stage" data-mail-stage="true" data-mail-scene="neighborhood">
      <div className="mail-stage-bg">
        <MailNeighborhood doors={scene.doors} />
      </div>
      <LaneSignpost />
      {accounts.map((account) => {
        const occupant = actors.find((actor) => actor.id === account.email && actor.indoor);
        const selected = selectedEmail === account.email;
        const inside = Boolean(occupant) || scene.doors[account.persona].occupantId === account.email;
        const unread = unreadFor(account.email);
        const showBadge = houseUnreadBadgeVisible(inside, unread);
        const hit = COTTAGE_HIT[account.persona];
        const chip = COTTAGES[account.persona].chip;
        return (
          <span key={`cottage-${account.email}`}>
            {inside ? (
              <>
                <button
                  type="button"
                  className={cn("mail-cottage-hit", selected && "is-selected")}
                  style={hit}
                  aria-pressed={selected}
                  aria-label={`${account.label} is inside the cottage`}
                  data-mail-cottage={account.persona}
                  onClick={() => onSelect(account.email)}
                />
                <button
                  type="button"
                  className={cn("mail-cottage-chip", selected && "is-selected")}
                  style={{ left: `${chip.x}%`, top: `${chip.y}%` }}
                  aria-pressed={selected}
                  aria-label={`${account.label}, inside`}
                  data-mail-indoor-chip={account.persona}
                  onClick={() => onSelect(account.email)}
                >
                  {SHORT_LABEL[account.persona]} · inside
                </button>
              </>
            ) : null}
            <HouseUnreadBadge persona={account.persona} unread={unread} visible={showBadge} />
          </span>
        );
      })}
      {actors.map((actor) => {
        const account = accounts.find((item) => item.email === actor.id);
        if (!account) return null;
        const unread = unreadFor(account.email);
        const selected = selectedEmail === account.email;
        const pose = poseFor(actor, unread, selected, account.persona);
        const walking =
          !reducedMotion &&
          (actor.mode === "roam" || actor.mode === "to-cottage" || actor.mode === "enter" || actor.mode === "exit");
        const speech = speechFor(account.email);
        const hidden = actor.indoor && actor.opacity < 0.08 && !selected;
        return (
          <button
            key={account.email}
            type="button"
            className={cn("mail-courier-actor group", selected && "is-selected", hidden && "is-indoor")}
            style={{
              left: `${actor.x}%`,
              top: `${actor.y}%`,
              zIndex: selected ? 8 : Math.round(actor.y),
              opacity: hidden ? 0 : actor.opacity,
              pointerEvents: hidden ? "none" : "auto",
            }}
            aria-pressed={selected}
            aria-expanded={selected}
            aria-hidden={hidden}
            tabIndex={hidden ? -1 : 0}
            aria-label={`${account.label}, ${speech}`}
            data-mail-courier={account.persona}
            data-pose={pose}
            data-mode={actor.mode}
            data-idle={actor.idleKind}
            data-attention={actor.attentionKind ?? ""}
            data-facing={actor.facing === 1 ? "right" : "left"}
            data-unread={unread}
            data-walking={walking ? "true" : "false"}
            data-indoor={actor.indoor ? "true" : "false"}
            onClick={() => onSelect(account.email)}
          >
            {selected ? <span className="mail-halo" aria-hidden="true" /> : null}
            {actor.mode === "wave" && actor.greetText ? (
              <span className="mail-greeting" data-mail-greeting="true">
                {actor.greetText}
              </span>
            ) : null}
            <span className="mail-speech pointer-events-none">{speech}</span>
            <MailCourier
              persona={account.persona}
              pose={pose === "sleep" && actor.mode !== "inside" ? "idle" : pose}
              unreadCount={unread}
              facing={actor.facing}
              walking={walking}
              reducedMotion={reducedMotion}
              indoor={actor.indoor}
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

function HouseUnreadBadge({
  persona,
  unread,
  visible,
}: {
  persona: MailPersona;
  unread: number;
  visible: boolean;
}) {
  const [exiting, setExiting] = useState(false);
  const [shownUnread, setShownUnread] = useState(unread);
  const [popToken, setPopToken] = useState(0);
  const wasVisible = useRef(visible);

  useEffect(() => {
    if (visible) {
      setShownUnread(unread);
      setExiting(false);
      wasVisible.current = true;
      setPopToken((token) => token + 1);
      return;
    }
    if (!wasVisible.current) return;
    setExiting(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      setExiting(false);
      wasVisible.current = false;
    }, reduce ? 0 : 220);
    return () => window.clearTimeout(timer);
  }, [visible, unread]);

  if (!visible && !exiting) return null;
  const anchor = HOUSE_UNREAD_BADGE_ANCHOR[persona];
  const displayUnread = visible ? unread : shownUnread;
  const label = formatHouseUnreadBadge(displayUnread);
  return (
    <span
      key={popToken}
      className={cn("mail-house-unread", !visible && exiting && "is-leaving")}
      style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
      data-mail-house-unread={persona}
      data-visible={visible ? "true" : "false"}
      data-count={label}
      aria-hidden={visible ? undefined : true}
      aria-label={houseUnreadBadgeLabel(displayUnread)}
    >
      {label}
    </span>
  );
}

function poseFor(actor: CourierActor, unread: number, selected: boolean, persona: MailPersona) {
  if (selected) return "selected" as const;
  if (actor.mode === "wave") return "wave" as const;
  if (actor.mode === "attention") return actor.attentionKind === "wave" || actor.attentionKind === "gesture" ? "wave" : "hop";
  if (actor.mode === "inside" || actor.indoor) return "sleep" as const;
  if (unread <= 0) return "idle" as const;
  return courierPose(unread, false, persona);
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
