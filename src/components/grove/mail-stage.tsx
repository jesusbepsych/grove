import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { courierPose, type MailAccount, type MailPersona } from "@/lib/grove/mail";
import {
  createMailHouseClickGate,
  defaultMailCharacterName,
  mailCharacterNamePlacement,
} from "@/lib/grove/mail-character-name";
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
import { MailRenameEditor } from "./mail-rename";

const COTTAGE_HIT: Record<MailPersona, { left: string; top: string; width: string; height: string }> = {
  everyday: { left: "6.8%", top: "18%", width: "14%", height: "24%" },
  scholar: { left: "42.4%", top: "14%", width: "15.5%", height: "26%" },
  studio: { left: "78%", top: "18.5%", width: "14.5%", height: "23.5%" },
};

const NAMEPLATE_ALIGN: Record<MailPersona, "start" | "center" | "end"> = {
  everyday: "start",
  scholar: "center",
  studio: "end",
};

export function MailStage({
  accounts,
  selectedEmail,
  unreadFor,
  speechFor,
  onSelect,
  onRename,
}: {
  accounts: MailAccount[];
  selectedEmail: string | null;
  unreadFor: (email: string) => number;
  speechFor: (email: string) => string;
  onSelect: (email: string) => void;
  onRename: (persona: MailPersona, name: string | null) => Promise<void> | void;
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
  const [renaming, setRenaming] = useState<MailPersona | null>(null);
  const [savedPersona, setSavedPersona] = useState<MailPersona | null>(null);
  const sceneRef = useRef(scene);
  const gatesRef = useRef(new Map<MailPersona, ReturnType<typeof createMailHouseClickGate>>());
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

  useEffect(() => {
    const gates = gatesRef.current;
    return () => {
      for (const gate of gates.values()) gate.cancel();
    };
  }, []);

  useEffect(() => {
    if (!savedPersona) return;
    const timer = window.setTimeout(() => setSavedPersona(null), reducedMotion ? 0 : 900);
    return () => window.clearTimeout(timer);
  }, [savedPersona, reducedMotion]);

  function gateFor(persona: MailPersona) {
    const existing = gatesRef.current.get(persona);
    if (existing) return existing;
    const created = createMailHouseClickGate();
    gatesRef.current.set(persona, created);
    return created;
  }

  function handleHouseClick(account: MailAccount, inside: boolean) {
    if (renaming) return;
    gateFor(account.persona).click(performance.now(), {
      onSingle: () => {
        if (inside) onSelect(account.email);
      },
      onDouble: () => setRenaming(account.persona),
    });
  }

  async function saveName(persona: MailPersona, name: string | null) {
    try {
      await onRename(persona, name);
      setRenaming(null);
      setSavedPersona(persona);
    } catch {
      // Keep the editor open so the owner can retry after a failed save.
    }
  }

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
        const displayName = account.displayName || defaultMailCharacterName(account.persona);
        const placement = mailCharacterNamePlacement(inside);
        const editing = renaming === account.persona;
        const anchor = HOUSE_UNREAD_BADGE_ANCHOR[account.persona];
        const align = NAMEPLATE_ALIGN[account.persona];
        return (
          <span key={`cottage-${account.email}`}>
            <button
              type="button"
              className={cn("mail-cottage-hit", selected && inside && "is-selected")}
              style={hit}
              aria-pressed={inside ? selected : undefined}
              aria-label={inside ? `${displayName} is inside the cottage` : `${displayName}'s cottage`}
              data-mail-cottage={account.persona}
              onClick={() => handleHouseClick(account, inside)}
            />
            {inside && !editing ? (
              <button
                type="button"
                className={cn("mail-cottage-chip", selected && "is-selected")}
                style={{ left: `${chip.x}%`, top: `${chip.y}%` }}
                aria-pressed={selected}
                aria-label={`${displayName}, inside`}
                data-mail-indoor-chip={account.persona}
                onClick={() => handleHouseClick(account, true)}
              >
                inside
              </button>
            ) : null}
            {editing ? (
              <span className="mail-rename-anchor" style={hit} data-align={align} data-mail-rename-anchor={account.persona}>
                <MailRenameEditor
                  persona={account.persona}
                  currentName={displayName}
                  align={align}
                  onSave={(name) => void saveName(account.persona, name)}
                  onReset={() => void saveName(account.persona, null)}
                  onCancel={() => setRenaming(null)}
                />
              </span>
            ) : placement === "house" ? (
              <HouseNamePlate
                persona={account.persona}
                name={displayName}
                unread={unread}
                showBadge={showBadge}
                selected={selected}
                saved={savedPersona === account.persona}
                align={align}
                anchor={anchor}
                onHouseClick={() => handleHouseClick(account, inside)}
              />
            ) : savedPersona === account.persona ? (
              <span
                className="mail-house-saved"
                style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                data-align={align}
                data-mail-rename-saved={account.persona}
                aria-hidden="true"
              />
            ) : null}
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
        const displayName = account.displayName || defaultMailCharacterName(account.persona);
        const showCourierName = mailCharacterNamePlacement(actor.indoor) === "courier";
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
            aria-label={`${displayName}, ${speech}`}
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
            {showCourierName ? (
              <span className="mail-courier-pill" data-mail-courier-name={account.persona}>
                <span>{displayName}</span>
                {unread > 0 ? (
                  <span className="mail-unread-badge" data-unread-badge="true">
                    {unread}
                  </span>
                ) : null}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function HouseNamePlate({
  persona,
  name,
  unread,
  showBadge,
  selected,
  saved,
  align,
  anchor,
  onHouseClick,
}: {
  persona: MailPersona;
  name: string;
  unread: number;
  showBadge: boolean;
  selected: boolean;
  saved: boolean;
  align: "start" | "center" | "end";
  anchor: { x: number; y: number };
  onHouseClick: () => void;
}) {
  return (
    <span
      className={cn("mail-house-nameplate", selected && "is-selected", saved && "is-saved")}
      style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
      data-align={align}
      data-mail-house-name={persona}
      data-placement="house"
    >
      <button
        type="button"
        className="mail-house-name"
        data-mail-house-name-label={persona}
        aria-label={`${name}, inside`}
        onClick={onHouseClick}
      >
        {name}
      </button>
      <HouseUnreadBadge persona={persona} unread={unread} visible={showBadge} />
    </span>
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
  const displayUnread = visible ? unread : shownUnread;
  const label = formatHouseUnreadBadge(displayUnread);
  return (
    <span
      key={popToken}
      className={cn("mail-house-unread", !visible && exiting && "is-leaving")}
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
