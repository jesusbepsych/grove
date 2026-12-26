import { useEffect, useRef } from "react";
import type { CashViewport } from "@/lib/grove/pitch-cash";
import { blitLayeredRig, loadLayeredImages, type LayeredImages } from "@/lib/grove/layered-draw";
import { createLayeredMotion, stepLayeredMotion, type LayeredMotion } from "@/lib/grove/layered-pose";
import { layeredRigFor, type LayeredPilotId } from "@/lib/grove/layered-rig";
import {
  MARKET_KEEPER_IDS,
  marketFigureSize,
  marketKeeperFor,
  marketShadowSrc,
  marketStillSrc,
  type MarketKeeperId,
} from "@/lib/grove/market-spritesheets";
import {
  clampFootToLane,
  createMarketKeeper,
  defaultMarketLayout,
  homeSpotForKeeper,
  idleDurationMs,
  KEEPER_CROSS_PAUSE_MS,
  KEEPER_PAUSE_RETRY_MS,
  keepersTooClose,
  personalityFor,
  planKeeperPath,
  resolveKeeperTarget,
  settleMarketKeeper,
  startDelayMs,
  type MarketKeeperActor,
  type MarketRowLayout,
} from "@/lib/grove/market-roam";
import { prefersReducedMotion } from "./gsap-setup";

type KeeperTrip = {
  target: { x: number; y: number };
  startX: number;
  startY: number;
  elapsed: number;
  duration: number;
  phase: "turn" | "walk" | "arrive";
  nextFacing: 1 | -1;
};

type KeeperRuntime = {
  actor: MarketKeeperActor;
  figure: HTMLDivElement;
  sprite: HTMLCanvasElement;
  still: HTMLImageElement;
  shadow: HTMLImageElement;
  layered: LayeredMotion;
  images: LayeredImages | null;
  trip: KeeperTrip | null;
  lastX: number;
  lastY: number;
  ctx: CanvasRenderingContext2D | null;
};

const KEEPER_PAD = 28;

export function MarketKeepers({
  pitchCount,
  viewport,
}: {
  pitchCount: number;
  viewport: CashViewport;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const layoutSeed = defaultMarketLayout(pitchCount, viewport);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || pitchCount <= 0) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let layout = measureLayout(root, pitchCount, viewport);
    const runtimes: KeeperRuntime[] = [];
    const timers: number[] = [];
    let raf = 0;
    let cancelled = false;

    const keepers = MARKET_KEEPER_IDS.filter((id) => homePitchIndexSafe(id) < pitchCount);

    for (const id of keepers) {
      const figure = root.querySelector<HTMLDivElement>(`[data-market-keeper="${id}"]`);
      const sprite = figure?.querySelector("canvas") ?? null;
      const still = figure?.querySelector<HTMLImageElement>("[data-keeper-still]") ?? null;
      const shadow = figure?.querySelector<HTMLImageElement>("[data-keeper-shadow]") ?? null;
      if (!figure || !sprite || !still || !shadow) continue;
      const pilot = id as LayeredPilotId;
      const runtime: KeeperRuntime = {
        actor: createMarketKeeper(id, layout, id === "barnaby" ? 11 : 29),
        figure,
        sprite,
        still,
        shadow,
        layered: createLayeredMotion(pilot, prefersReducedMotion()),
        images: null,
        trip: null,
        lastX: 0,
        lastY: 0,
        ctx: null,
      };
      runtime.lastX = runtime.actor.x;
      runtime.lastY = runtime.actor.y;
      runtimes.push(runtime);
      const rig = layeredRigFor(pilot);
      loadLayeredImages(
        pilot,
        rig.parts.map((part) => part.id),
      )
        .then((images) => {
          if (cancelled) return;
          runtime.images = images;
          runtime.still.hidden = true;
          runtime.sprite.hidden = false;
        })
        .catch(() => {
          runtime.still.hidden = false;
          runtime.sprite.hidden = true;
        });
    }

    const place = (runtime: KeeperRuntime) => {
      const size = marketFigureSize(runtime.actor.id, viewport);
      runtime.figure.style.width = `${size.width}px`;
      runtime.figure.style.height = `${size.height}px`;
      runtime.figure.style.left = `${runtime.actor.x}%`;
      runtime.figure.style.top = `${runtime.actor.y}%`;
      runtime.figure.dataset.keeperMode = runtime.actor.mode;
      runtime.figure.dataset.keeperX = runtime.actor.x.toFixed(2);
      runtime.figure.dataset.keeperY = runtime.actor.y.toFixed(2);
      runtime.figure.dataset.keeperFacing = runtime.actor.facing === 1 ? "right" : "left";
      runtime.figure.dataset.motionState = runtime.layered.machine.state;
      runtime.figure.style.zIndex = String(Math.round(runtime.actor.y * 10));
      runtime.sprite.style.transform = "none";
      runtime.still.style.transform = "none";
      const lift = runtime.actor.hopLift;
      const shadowScale = 1 - Math.min(0.18, lift * 0.9);
      runtime.shadow.style.transform = `translateX(-50%) scale(${shadowScale})`;
      runtime.shadow.style.opacity = String(0.72 - lift * 0.25);
    };

    const drawRuntime = (runtime: KeeperRuntime, dtSec: number, now: number) => {
      const reducedNow = prefersReducedMotion();
      const groundW = layout.groundWidthPx || 1;
      const travelPct = Math.hypot(runtime.actor.x - runtime.lastX, runtime.actor.y - runtime.lastY);
      const travelPx = (travelPct / 100) * groundW;
      runtime.lastX = runtime.actor.x;
      runtime.lastY = runtime.actor.y;
      const size = marketFigureSize(runtime.actor.id, viewport);
      const rig = layeredRigFor(runtime.actor.id as LayeredPilotId);
      const scale = Math.min((size.width * 0.92) / rig.assembledSize.width, (size.height * 0.96) / rig.assembledSize.height);
      const stridePx = Math.max(12, 200 * scale);
      const desired =
        runtime.trip?.phase === "turn"
          ? "turn"
          : runtime.trip?.phase === "arrive"
            ? "arrive"
            : runtime.trip?.phase === "walk"
              ? "walk"
              : "carry";
      runtime.layered = stepLayeredMotion(
        runtime.layered,
        {
          desired,
          facing: runtime.actor.facing,
          speed: dtSec > 0 ? travelPx / dtSec : 0,
          travelPx,
          stridePx,
          drawScale: scale,
          turnMs: personalityFor(runtime.actor.id).turnMs,
          reducedMotion: reducedNow,
          now,
          tap: runtime.figure.dataset.react === "1",
        },
        dtSec,
      );
      if (runtime.figure.dataset.react === "1" && runtime.layered.machine.elapsedMs > 420) {
        runtime.figure.dataset.react = "0";
      }
      if (!runtime.images) return;
      const cssW = size.width + KEEPER_PAD * 2;
      const cssH = size.height + KEEPER_PAD;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));
      if (runtime.sprite.width !== pixelW || runtime.sprite.height !== pixelH) {
        runtime.sprite.width = pixelW;
        runtime.sprite.height = pixelH;
      }
      runtime.sprite.style.left = `${-KEEPER_PAD}px`;
      runtime.sprite.style.top = `${-KEEPER_PAD}px`;
      runtime.sprite.style.width = `${cssW}px`;
      runtime.sprite.style.height = `${cssH}px`;
      runtime.sprite.style.right = "auto";
      runtime.sprite.style.bottom = "auto";
      if (!runtime.ctx) runtime.ctx = runtime.sprite.getContext("2d");
      const ctx2d = runtime.ctx;
      if (!ctx2d) return;
      blitLayeredRig(ctx2d, runtime.layered, runtime.images, size.width, size.height, KEEPER_PAD, dpr);
      runtime.sprite.hidden = false;
      runtime.still.hidden = true;
      runtime.sprite.dataset.walkFrame = runtime.layered.footfall ? "footfall" : runtime.layered.machine.state;
    };

    const stopMotion = () => {
      for (const runtime of runtimes) runtime.trip = null;
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const restAll = () => {
      layout = measureLayout(root, pitchCount, viewport);
      for (const runtime of runtimes) {
        runtime.actor = settleMarketKeeper(runtime.actor, layout);
        runtime.trip = null;
        place(runtime);
      }
    };

    const scheduleTrip = (runtime: KeeperRuntime) => {
      if (cancelled || prefersReducedMotion()) return;
      layout = measureLayout(root, pitchCount, viewport);
      const personality = personalityFor(runtime.actor.id);
      const other = runtimes.find((item) => item !== runtime)?.actor ?? null;
      const path = planKeeperPath(runtime.actor, layout, Math.random, other ? { x: other.x, y: other.y } : null);
      const planned = path[path.length - 1] ?? homeSpotForKeeper(runtime.actor.id, layout);
      const resolved = resolveKeeperTarget(runtime.actor, planned, other ? { x: other.x, y: other.y } : null, layout);
      if (resolved.pause) {
        runtime.actor.mode = "idle";
        place(runtime);
        const timer = window.setTimeout(() => scheduleTrip(runtime), KEEPER_PAUSE_RETRY_MS);
        timers.push(timer);
        return;
      }
      const target = clampFootToLane(runtime.actor.id, resolved.target, layout);
      const nextFacing: 1 | -1 = target.x >= runtime.actor.x ? 1 : -1;
      const distance = Math.hypot(target.x - runtime.actor.x, target.y - runtime.actor.y);
      const duration = Math.max(0.45, distance / personality.speed);
      const needsTurn = Math.abs(target.x - runtime.actor.x) > 0.6 && nextFacing !== runtime.actor.facing;
      runtime.trip = {
        target,
        startX: runtime.actor.x,
        startY: runtime.actor.y,
        elapsed: 0,
        duration,
        phase: needsTurn ? "turn" : "walk",
        nextFacing,
      };
      runtime.actor.mode = needsTurn ? "turn" : "roam";
      place(runtime);
    };

    const advanceTrip = (runtime: KeeperRuntime, dtSec: number) => {
      const trip = runtime.trip;
      if (!trip || prefersReducedMotion()) return;
      trip.elapsed += dtSec;
      if (trip.phase === "turn") {
        runtime.actor.mode = "turn";
        if (trip.elapsed >= personalityFor(runtime.actor.id).turnMs / 1000) {
          runtime.actor.facing = trip.nextFacing;
          trip.phase = "walk";
          trip.elapsed = 0;
          trip.startX = runtime.actor.x;
          trip.startY = runtime.actor.y;
          runtime.actor.mode = "roam";
        }
        place(runtime);
        return;
      }
      if (trip.phase === "arrive") {
        runtime.actor.mode = "idle";
        if (trip.elapsed >= 0.18) {
          runtime.trip = null;
          runtime.actor.hopLift = 0;
          place(runtime);
          const timer = window.setTimeout(() => scheduleTrip(runtime), idleDurationMs(runtime.actor.id));
          timers.push(timer);
        }
        return;
      }
      const u = Math.min(1, trip.elapsed / trip.duration);
      const eased = u * u * (3 - 2 * u);
      const next = clampFootToLane(
        runtime.actor.id,
        {
          x: trip.startX + (trip.target.x - trip.startX) * eased,
          y: trip.startY + (trip.target.y - trip.startY) * eased,
        },
        layout,
      );
      const neighbor = runtimes.find((item) => item !== runtime)?.actor ?? null;
      if (neighbor && keepersTooClose(next, neighbor, layout)) {
        const currentGap = Math.abs(runtime.actor.x - neighbor.x);
        const nextGap = Math.abs(next.x - neighbor.x);
        if (nextGap <= currentGap + 0.05) {
          runtime.trip = null;
          runtime.actor.mode = "idle";
          runtime.actor.facing = runtime.actor.x <= neighbor.x ? -1 : 1;
          place(runtime);
          const timer = window.setTimeout(() => scheduleTrip(runtime), KEEPER_CROSS_PAUSE_MS);
          timers.push(timer);
          return;
        }
      }
      runtime.actor.x = next.x;
      runtime.actor.y = next.y;
      runtime.actor.mode = "roam";
      runtime.actor.hopLift = Math.abs(Math.sin(runtime.layered.phase * Math.PI * 2)) * personalityFor(runtime.actor.id).hop;
      place(runtime);
      if (u >= 1) {
        runtime.actor.x = trip.target.x;
        runtime.actor.y = trip.target.y;
        trip.phase = "arrive";
        trip.elapsed = 0;
        runtime.actor.mode = "idle";
        place(runtime);
      }
    };

    const onResize = () => {
      layout = measureLayout(root, pitchCount, viewport);
      if (prefersReducedMotion()) restAll();
    };

    const onMotionChange = () => {
      if (prefersReducedMotion()) {
        stopMotion();
        restAll();
      }
    };

    const onReact = (event: Event) => {
      const figure = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-market-keeper]");
      if (!figure) return;
      figure.dataset.react = "1";
    };

    window.addEventListener("resize", onResize);
    media.addEventListener("change", onMotionChange);
    root.addEventListener("pointerdown", onReact);

    if (prefersReducedMotion()) {
      restAll();
    } else {
      for (const runtime of runtimes) {
        runtime.actor.mode = "idle";
        place(runtime);
        const timer = window.setTimeout(() => scheduleTrip(runtime), startDelayMs(runtime.actor.id));
        timers.push(timer);
      }
    }

    let last = performance.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      for (const runtime of runtimes) {
        advanceTrip(runtime, dt);
        drawRuntime(runtime, dt, now / 1000);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      media.removeEventListener("change", onMotionChange);
      root.removeEventListener("pointerdown", onReact);
      stopMotion();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [pitchCount, viewport]);

  if (pitchCount <= 0) return null;

  return (
    <div ref={rootRef} className="market-row-keepers" data-market-keepers="" aria-hidden="true">
      {MARKET_KEEPER_IDS.filter((_, index) => index < pitchCount).map((id) => {
        const keeper = marketKeeperFor(id);
        if (!keeper) return null;
        const size = marketFigureSize(id, viewport);
        const home = homeSpotForKeeper(id, layoutSeed);
        return (
          <div
            key={id}
            className="market-keeper"
            data-market-keeper={id}
            data-keeper-home={String(homePitchIndexSafe(id) + 1)}
            style={{ width: size.width, height: size.height, left: `${home.x}%`, top: `${home.y}%` }}
          >
            <img
              className="market-keeper-shadow"
              data-keeper-shadow=""
              src={marketShadowSrc(id) ?? keeper.shadowSrc}
              alt=""
              width={keeper.shadowWidth}
              height={keeper.shadowHeight}
              draggable={false}
            />
            <img
              className="market-keeper-still"
              data-keeper-still=""
              src={marketStillSrc(id) ?? keeper.stillSrc}
              alt=""
              width={keeper.stillWidth}
              height={keeper.stillHeight}
              draggable={false}
            />
            <canvas className="market-keeper-sprite" width={size.width} height={size.height} hidden />
          </div>
        );
      })}
    </div>
  );
}

function homePitchIndexSafe(id: MarketKeeperId): number {
  return id === "barnaby" ? 0 : 1;
}

function measureLayout(root: HTMLElement, pitchCount: number, viewport: CashViewport): MarketRowLayout {
  const fallback = defaultMarketLayout(pitchCount, viewport);
  const ground = root.parentElement;
  if (!ground) return fallback;
  const groundBox = ground.getBoundingClientRect();
  if (groundBox.width < 8 || groundBox.height < 8) return fallback;
  const pitches = [...ground.querySelectorAll<HTMLElement>("[data-pitch]")];
  if (!pitches.length) return fallback;
  const layout = defaultMarketLayout(pitches.length, viewport);
  layout.pitches = pitches.map((pitch, index) => {
    const box = pitch.getBoundingClientRect();
    const minX = ((box.left - groundBox.left) / groundBox.width) * 100;
    const maxX = ((box.right - groundBox.left) / groundBox.width) * 100;
    const minY = ((box.top - groundBox.top) / groundBox.height) * 100;
    const maxY = ((box.bottom - groundBox.top) / groundBox.height) * 100;
    const amount = pitch.querySelector<HTMLElement>(
      viewport === "tile" ? ".market-pitch-amount-under" : ".market-pitch-chalk",
    );
    const cashItems = [...pitch.querySelectorAll<HTMLElement>("[data-cash-item], [data-cash-empty]")];
    const cashBoxes = cashItems.map((item) => item.getBoundingClientRect()).filter((box) => box.width > 0);
    const amountBox = amount?.getBoundingClientRect();
    const zoneBoxes = [...cashBoxes, ...(amountBox ? [amountBox] : [])];
    const amountZone = zoneBoxes.length
      ? {
          minX: Math.min(...zoneBoxes.map((box) => ((box.left - groundBox.left) / groundBox.width) * 100)) - 2,
          maxX: Math.max(...zoneBoxes.map((box) => ((box.right - groundBox.left) / groundBox.width) * 100)) + 3,
          minY: Math.min(...zoneBoxes.map((box) => ((box.top - groundBox.top) / groundBox.height) * 100)) - 4,
          maxY: Math.max(...zoneBoxes.map((box) => ((box.bottom - groundBox.top) / groundBox.height) * 100)) + 3,
        }
      : fallback.pitches[index]?.amountZone ?? { minX, maxX: minX + 18, minY: maxY - 16, maxY };
    for (const item of cashItems) {
      const box = item.getBoundingClientRect();
      const footY = ((box.bottom - groundBox.top) / groundBox.height) * 100;
      item.style.zIndex = String(Math.round(footY * 10));
    }
    const tile = pitch.querySelector<HTMLElement>(".market-pitch-tile") ?? pitch;
    const tileBox = tile.getBoundingClientRect();
    const tileMaxY = ((tileBox.bottom - groundBox.top) / groundBox.height) * 100;
    return {
      index,
      minX,
      maxX,
      minY: ((tileBox.top - groundBox.top) / groundBox.height) * 100,
      maxY: tileMaxY,
      amountZone,
    };
  });
  layout.pitchCount = layout.pitches.length;
  layout.groundWidthPx = groundBox.width;
  layout.groundHeightPx = groundBox.height;
  const headerEl = ground.closest("[data-market-row]")?.querySelector<HTMLElement>("[data-market-header]");
  const headerBox = headerEl?.getBoundingClientRect();
  layout.header = headerBox
    ? {
        left: ((headerBox.left - groundBox.left) / groundBox.width) * 100,
        right: ((headerBox.right - groundBox.left) / groundBox.width) * 100,
        top: ((headerBox.top - groundBox.top) / groundBox.height) * 100,
        bottom: ((headerBox.bottom - groundBox.top) / groundBox.height) * 100,
      }
    : fallback.header;
  if (viewport === "tile") {
    const amountBottom = Math.max(...layout.pitches.map((pitch) => pitch.amountZone.maxY), 58);
    layout.bounds = {
      minX: 4,
      maxX: 96,
      minY: Math.min(92, amountBottom + 4),
      maxY: 94,
    };
  } else {
    layout.bounds = {
      minX: Math.max(4, (layout.pitches[0]?.minX ?? 6) - 1),
      maxX: Math.min(96, (layout.pitches[layout.pitches.length - 1]?.maxX ?? 94) + 1),
      minY: 8,
      maxY: 90,
    };
  }
  return layout;
}
