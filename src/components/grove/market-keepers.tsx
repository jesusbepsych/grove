import { useEffect, useRef } from "react";
import type { CashViewport } from "@/lib/grove/pitch-cash";
import {
  MARKET_KEEPER_IDS,
  alignedMarketDrawRect,
  marketFigureSize,
  marketIdleClipFor,
  marketIdleSheetSrc,
  marketKeeperFor,
  marketShadowSrc,
  marketSpriteFrameIndex,
  marketSpriteFrameSourceRect,
  marketStillSrc,
  marketWalkClipFor,
  marketWalkSheetFlip,
  marketWalkSheetSrc,
  shouldPlayMarketSheet,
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
import { ensureGsapClient, prefersReducedMotion } from "./gsap-setup";

type KeeperRuntime = {
  actor: MarketKeeperActor;
  figure: HTMLDivElement;
  sprite: HTMLCanvasElement;
  still: HTMLImageElement;
  shadow: HTMLImageElement;
  walkImage: HTMLImageElement | null;
  idleImage: HTMLImageElement | null;
  walkLoaded: boolean;
  idleLoaded: boolean;
  phase: number;
  tween: { kill: () => void; pause: () => void } | null;
};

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

    const gsap = ensureGsapClient();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let layout = measureLayout(root, pitchCount, viewport);
    const runtimes: KeeperRuntime[] = [];
    const timers: number[] = [];
    let raf = 0;
    let cancelled = false;
    const ctx = gsap?.context(() => undefined, root);

    const keepers = MARKET_KEEPER_IDS.filter((id) => homePitchIndexSafe(id) < pitchCount);

    for (const id of keepers) {
      const figure = root.querySelector<HTMLDivElement>(`[data-market-keeper="${id}"]`);
      const sprite = figure?.querySelector("canvas") ?? null;
      const still = figure?.querySelector<HTMLImageElement>("[data-keeper-still]") ?? null;
      const shadow = figure?.querySelector<HTMLImageElement>("[data-keeper-shadow]") ?? null;
      if (!figure || !sprite || !still || !shadow) continue;
      const runtime: KeeperRuntime = {
        actor: createMarketKeeper(id, layout, id === "barnaby" ? 11 : 29),
        figure,
        sprite,
        still,
        shadow,
        walkImage: null,
        idleImage: null,
        walkLoaded: false,
        idleLoaded: false,
        phase: 0,
        tween: null,
      };
      runtimes.push(runtime);
      loadImage(marketWalkSheetSrc(id), (image) => {
        if (cancelled) return;
        runtime.walkImage = image;
        runtime.walkLoaded = Boolean(image);
      });
      loadImage(marketIdleSheetSrc(id), (image) => {
        if (cancelled) return;
        runtime.idleImage = image;
        runtime.idleLoaded = Boolean(image);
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
      runtime.figure.style.zIndex = String(Math.round(runtime.actor.y * 10));
      const flip = marketWalkSheetFlip(runtime.actor.facing, "right");
      runtime.sprite.style.transform = flip < 0 ? "scaleX(-1)" : "none";
      runtime.still.style.transform = flip < 0 ? "scaleX(-1)" : "none";
      const lift = runtime.actor.hopLift;
      const shadowScale = 1 - Math.min(0.18, lift * 0.9);
      runtime.shadow.style.transform = `translateX(-50%) scale(${shadowScale})`;
      runtime.shadow.style.opacity = String(0.72 - lift * 0.25);
    };

    const drawRuntime = (runtime: KeeperRuntime, dtSec: number) => {
      const reducedNow = prefersReducedMotion();
      const walking = runtime.actor.mode === "roam";
      const clip = walking ? marketWalkClipFor(runtime.actor.id) : marketIdleClipFor(runtime.actor.id);
      const image = walking ? runtime.walkImage : runtime.idleImage;
      const loaded = walking ? runtime.walkLoaded : runtime.idleLoaded;
      const play = shouldPlayMarketSheet({
        keeperId: runtime.actor.id,
        walking,
        sheetLoaded: loaded,
        reducedMotion: reducedNow,
      });
      runtime.still.hidden = play;
      runtime.sprite.hidden = !play;
      if (!play || !clip || !image) {
        runtime.sprite.dataset.walkFrame = "";
        return;
      }
      runtime.phase += dtSec;
      const cssW = Math.max(1, runtime.sprite.clientWidth);
      const cssH = Math.max(1, runtime.sprite.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));
      if (runtime.sprite.width !== pixelW || runtime.sprite.height !== pixelH) {
        runtime.sprite.width = pixelW;
        runtime.sprite.height = pixelH;
      }
      const ctx2d = runtime.sprite.getContext("2d");
      if (!ctx2d) return;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, cssW, cssH);
      const frame = marketSpriteFrameIndex(runtime.phase, clip.fps, clip.frames);
      const source = marketSpriteFrameSourceRect(clip, frame);
      const dest = alignedMarketDrawRect({ cssW, cssH, clip });
      ctx2d.imageSmoothingEnabled = true;
      ctx2d.imageSmoothingQuality = "high";
      ctx2d.drawImage(image, source.sx, source.sy, source.sw, source.sh, dest.dx, dest.dy, dest.dw, dest.dh);
      runtime.sprite.dataset.walkFrame = String(frame);
    };

    const stopMotion = () => {
      for (const runtime of runtimes) {
        runtime.tween?.kill();
        runtime.tween = null;
      }
      ctx?.kill();
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const restAll = () => {
      layout = measureLayout(root, pitchCount, viewport);
      for (const runtime of runtimes) {
        runtime.actor = settleMarketKeeper(runtime.actor, layout);
        place(runtime);
        runtime.still.hidden = false;
        runtime.sprite.hidden = true;
      }
    };

    const scheduleTrip = (runtime: KeeperRuntime) => {
      if (cancelled || prefersReducedMotion() || !gsap) return;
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
      const startTravel = () => {
        if (cancelled || prefersReducedMotion()) return;
        runtime.actor.mode = "roam";
        runtime.actor.facing = nextFacing;
        runtime.phase = 0;
        const distance = Math.hypot(target.x - runtime.actor.x, target.y - runtime.actor.y);
        const duration = Math.max(0.45, distance / personality.speed);
        const proxy = { x: runtime.actor.x, y: runtime.actor.y };
        const tween = gsap.to(proxy, {
          x: target.x,
          y: target.y,
          duration,
          ease: personality.ease,
          onUpdate: () => {
            const neighbor = runtimes.find((item) => item !== runtime)?.actor ?? null;
            const next = clampFootToLane(runtime.actor.id, { x: proxy.x, y: proxy.y }, layout);
            if (neighbor && keepersTooClose(next, neighbor, layout)) {
              const currentGap = Math.abs(runtime.actor.x - neighbor.x);
              const nextGap = Math.abs(next.x - neighbor.x);
              if (nextGap <= currentGap + 0.05) {
                runtime.tween?.pause();
                runtime.tween = null;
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
            runtime.actor.hopLift = Math.abs(Math.sin(runtime.phase * Math.PI * 2)) * personality.hop;
            const sway = Math.sin(runtime.phase * Math.PI * 2) * personality.swayDeg;
            runtime.figure.style.setProperty("--keeper-sway", `${sway}deg`);
            place(runtime);
          },
          onComplete: () => {
            runtime.tween = null;
            runtime.actor.x = target.x;
            runtime.actor.y = target.y;
            runtime.actor.mode = "idle";
            runtime.actor.hopLift = 0;
            runtime.phase = 0;
            runtime.figure.style.setProperty("--keeper-sway", "0deg");
            place(runtime);
            const timer = window.setTimeout(() => scheduleTrip(runtime), idleDurationMs(runtime.actor.id));
            timers.push(timer);
          },
        });
        runtime.tween = tween;
        ctx?.add(() => tween);
      };

      if (Math.abs(target.x - runtime.actor.x) > 0.6 && nextFacing !== runtime.actor.facing) {
        runtime.actor.mode = "turn";
        place(runtime);
        const timer = window.setTimeout(() => {
          runtime.actor.facing = nextFacing;
          startTravel();
        }, personality.turnMs);
        timers.push(timer);
        return;
      }
      startTravel();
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

    window.addEventListener("resize", onResize);
    media.addEventListener("change", onMotionChange);

    if (prefersReducedMotion() || !gsap) {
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
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      for (const runtime of runtimes) drawRuntime(runtime, dt);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      media.removeEventListener("change", onMotionChange);
      stopMotion();
      if (raf) window.cancelAnimationFrame(raf);
      ctx?.revert();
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

function loadImage(src: string | null, done: (image: HTMLImageElement | null) => void) {
  if (!src) {
    done(null);
    return;
  }
  const image = new Image();
  image.decoding = "async";
  image.onload = () => done(image);
  image.onerror = () => done(null);
  image.src = src;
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
