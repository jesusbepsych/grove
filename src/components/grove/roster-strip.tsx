import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ROSTER_CARD_SLOT,
  ROSTER_DRAG_THRESHOLD_PX,
  fadeMaskAttribute,
  fadeMaskState,
  overflowViewportWidth,
  readRosterScroll,
  rosterOverflows,
  stripAvailableWidth,
  visibleCapacity,
  writeRosterScroll,
} from "@/lib/grove/roster-strip";
import { botIsManualOnly, statusFor } from "@/lib/grove/model";
import { poseWithLiveRun } from "@/lib/grove/live-status";
import { useBotLiveStatus } from "@/lib/grove/use-bot-live-status";
import { useGrove } from "@/lib/grove/store";
import type { Bot } from "@/lib/grove/types";
import { ConnectDialog } from "./connect-dialog";
import { LiveRunBeacon } from "./live-run";
import { BotSignatureChip } from "./bot-signature-chip";
import { Robot } from "./robot";

export function Roster({ now, bots }: { now: Date; bots: Bot[] }) {
  const setOpenBot = useGrove((state) => state.setOpenBot);
  const live = useBotLiveStatus();
  const [connect, setConnect] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    pointerId: -1,
    startX: 0,
    startScroll: 0,
    dragging: false,
    suppressClick: false,
  });
  const restoredRef = useRef(false);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [fade, setFade] = useState({ left: false, right: false });

  const capacity = visibleCapacity(availableWidth);
  const overflowing = rosterOverflows(bots.length, capacity, availableWidth || undefined);
  const viewportWidth = overflowing && availableWidth > 0 ? overflowViewportWidth(availableWidth, capacity) : undefined;

  const syncFade = () => {
    const strip = stripRef.current;
    if (!strip) return;
    if (restoredRef.current) writeRosterScroll(strip.scrollLeft);
    setFade(fadeMaskState(strip.scrollLeft, strip.clientWidth, strip.scrollWidth));
  };

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => setAvailableWidth(stripAvailableWidth(row.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip || availableWidth <= 0) return;
    strip.scrollLeft = readRosterScroll();
    restoredRef.current = true;
    setFade(fadeMaskState(strip.scrollLeft, strip.clientWidth, strip.scrollWidth));
    return () => writeRosterScroll(strip.scrollLeft);
  }, [bots.length, availableWidth, overflowing, viewportWidth]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const strip = stripRef.current;
    if (!strip || !overflowing) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScroll: strip.scrollLeft,
      dragging: false,
      suppressClick: false,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const strip = stripRef.current;
    if (!strip || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.startX;
    if (!drag.dragging && Math.abs(delta) < ROSTER_DRAG_THRESHOLD_PX) return;
    if (!drag.dragging) {
      drag.dragging = true;
      drag.suppressClick = true;
      setDragging(true);
      strip.setPointerCapture(event.pointerId);
    }
    strip.scrollLeft = drag.startScroll - delta;
    syncFade();
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const strip = stripRef.current;
    if (drag.pointerId !== event.pointerId) return;
    if (strip?.hasPointerCapture(event.pointerId)) strip.releasePointerCapture(event.pointerId);
    drag.pointerId = -1;
    drag.dragging = false;
    setDragging(false);
    syncFade();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const strip = stripRef.current;
    if (!strip) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    strip.scrollBy({ left: event.key === "ArrowRight" ? ROSTER_CARD_SLOT : -ROSTER_CARD_SLOT, behavior: "smooth" });
  };

  return (
    <>
      <div ref={rowRef} className="roster-row flex w-full min-w-0 shrink-0 items-stretch gap-3">
        <div
          ref={stripRef}
          className="roster-strip"
          data-overflow={overflowing ? "true" : "false"}
          data-fade={fadeMaskAttribute(fade)}
          data-dragging={dragging ? "true" : "false"}
          tabIndex={0}
          role="region"
          aria-label="Bot roster"
          style={viewportWidth != null ? { maxWidth: viewportWidth, width: viewportWidth } : undefined}
          onScroll={syncFade}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          onClickCapture={(event) => {
            if (!dragRef.current.suppressClick) return;
            event.preventDefault();
            event.stopPropagation();
            dragRef.current.suppressClick = false;
          }}
        >
          {bots.map((bot) => {
            const liveRunning = live.byBotId[bot.id]?.status === "running";
            const arrived = Boolean(live.arrivedBotIds[bot.id]);
            return (
            <button
              key={bot.id}
              type="button"
              onClick={() => setOpenBot(bot.id)}
              className={`roster-strip-card relative flex flex-col items-center rounded-2xl bg-paper px-2 py-2 shadow-card${liveRunning ? " live-run-card" : ""}${arrived ? " dispatch-arrived-card" : ""}`}
              data-live-running={liveRunning ? "true" : "false"}
            >
              <span className="relative">
                <BotSignatureChip bot={bot} size={48}>
                  <Robot bot={bot} now={now} status={poseWithLiveRun(statusFor(bot, now), liveRunning)} roam="strip" className="size-12" />
                </BotSignatureChip>
                {liveRunning ? <LiveRunBeacon className="absolute -right-0.5 -top-0.5" /> : null}
              </span>
              <span className="mt-1 max-w-full truncate text-sm">{bot.name}</span>
              {bot.placeholder ? <span className="text-[11px] leading-tight text-clay">Placeholder</span> : null}
              {bot.sample ? <span className="text-[11px] leading-tight text-clay">Sample</span> : null}
              {bot.pending ? <span className="text-[11px] leading-tight text-clay">Pending</span> : null}
              {bot.live && bot.routines.length > 0 && bot.routines.every((routine) => routine.paused) ? (
                <span className="text-[11px] leading-tight text-clay">Paused</span>
              ) : null}
              {bot.live && botIsManualOnly(bot) ? (
                <span className="text-[11px] leading-tight text-teal-deep">Manual</span>
              ) : null}
            </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setConnect(true)}
          className="roster-connect flex flex-col items-center justify-center rounded-2xl border border-dashed border-line text-sm text-mute"
        >
          Connect
        </button>
      </div>
      {connect ? <ConnectDialog onClose={() => setConnect(false)} /> : null}
    </>
  );
}
