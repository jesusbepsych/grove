import { useEffect, useRef } from "react";

type Springs = { cur: number[]; vel: number[]; blob: number[]; bvel: number[] };
type Parts = {
  torso: SVGGraphicsElement | null;
  head: SVGGraphicsElement | null;
  armL: SVGGraphicsElement | null;
  armR: SVGGraphicsElement | null;
  legL: SVGGraphicsElement | null;
  legR: SVGGraphicsElement | null;
  blobs: SVGGElement[];
};

const nodes = new Set<SVGElement>();
const springs = new Map<SVGElement, Springs>();
const parts = new Map<SVGElement, Parts>();
let frame = 0;
let last = 0;

type Level = "calm" | "light" | "busy" | "emergency";

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function noise(t: number) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hash(i) * 2 - 1;
  const b = hash(i + 1) * 2 - 1;
  return a + (b - a) * u;
}

function pace(personality: string | undefined) {
  if (personality === "energetic") return 1.35;
  if (personality === "calm") return 0.72;
  if (personality === "precise") return 0.88;
  return 1;
}

function wobble(personality: string | undefined) {
  if (personality === "precise") return 0.3;
  if (personality === "curious") return 1.2;
  if (personality === "calm") return 0.4;
  return 0.75;
}

function blobCount(level: Level) {
  if (level === "emergency") return 6;
  if (level === "busy") return 5;
  if (level === "light") return 2;
  return 1;
}

function blobHome(level: Level, index: number, time: number) {
  const tight = level === "emergency" ? 0.32 : level === "busy" ? 0.55 : level === "light" ? 0.95 : 1.25;
  const rate = level === "emergency" ? 2.5 : level === "busy" ? 1.35 : level === "light" ? 0.55 : 0.22;
  const angle = time * rate + index * (level === "emergency" ? 0.7 : 1.15);
  const radius = (level === "calm" ? 34 : 18 + (index % 3) * 10) * tight;
  return [80 + Math.cos(angle) * radius, 48 + Math.sin(angle * 0.85) * radius * (level === "emergency" ? 0.7 : 0.38)];
}

function goal(el: SVGElement, time: number) {
  if (el.dataset.motion === "density") {
    const level = (el.dataset.level ?? "calm") as Level;
    if (level === "emergency") {
      return [
        Math.sin(time * 6.2) * 1.2,
        Math.sin(time * 8) * 7,
        Math.sin(time * 7.2) * 9,
        Math.sin(time * 9) * 46,
        Math.sin(time * 9 + 1.2) * -40,
        14,
      ];
    }
    if (level === "busy") {
      return [
        Math.sin(time * 3.2) * 0.75,
        Math.sin(time * 2.6) * 3,
        Math.sin(time * 2.2) * -5,
        Math.sin(time * 4.2) * 28,
        Math.sin(time * 4.2 + Math.PI) * 24,
        8,
      ];
    }
    const energy = level === "light" ? 0.4 : 0.08;
    const [x] = blobHome(level, 0, time);
    const reach = level === "calm" ? 4 : Math.max(-20, Math.min(22, (x - 80) * 0.45));
    return [
      Math.sin(time * (0.6 + energy)) * (level === "calm" ? 0.22 : 0.45),
      Math.sin(time * 0.7) * energy,
      (x - 80) * (level === "calm" ? 0.02 : 0.06),
      reach,
      level === "calm" ? 3 : 8,
      energy,
    ];
  }
  const status = el.dataset.status ?? "idle";
  const personality = el.dataset.personality;
  const aged = el.dataset.stage === "senior" || el.dataset.stage === "legend" ? 7 : 0;
  const t = time * pace(personality);
  const n = wobble(personality);
  if (status === "sleeping") {
    return [Math.sin(t * 0.85) * 0.48, noise(t * 0.22) * 0.16, 16, 24, 22, aged + 4];
  }
  if (status === "working") {
    return [
      Math.sin(t * 3.1) * 0.7,
      Math.sin(t * 2.1) * 1.8,
      Math.sin(t * 2.1) * -5,
      Math.sin(t * 6.4) * 40,
      Math.sin(t * 6.4 + Math.PI) * 34,
      aged + 6,
    ];
  }
  if (status === "preparing") {
    return [
      Math.sin(t * 1.35) * 0.7,
      Math.sin(t * 0.9) * 1.1,
      -9 + Math.sin(t * 1.1) * 3,
      -72 + Math.sin(t * 1.25) * 10,
      16 + Math.sin(t * 1.05 + 0.7) * 6,
      aged + 2,
    ];
  }
  return [
    Math.sin(t * 1.65) * 1.25,
    Math.sin(t * 0.8) * 1.45 + noise(t * 0.5) * 0.7 * n,
    Math.sin(t * 0.55) * 6 + noise(t * 0.37 + 3) * 3 * n,
    Math.sin(t * 0.8 + 0.4) * 12,
    Math.sin(t * 0.8 + 2.1) * -11,
    aged,
  ];
}

function springTune(el: SVGElement) {
  const status = el.dataset.status;
  const level = el.dataset.level;
  if (level === "emergency") return [22, 3.8];
  if (level === "busy" || status === "working") return [15, 5.8];
  if (status === "sleeping" || level === "calm") return [4.2, 6];
  if (status === "preparing" || level === "light") return [9, 4.6];
  return [8, 5.4];
}

function readParts(el: SVGElement): Parts {
  const cached = parts.get(el);
  if (cached) return cached;
  const next: Parts = {
    torso: el.querySelector(".torso, .d-body"),
    head: el.querySelector(".head, .d-head"),
    armL: el.querySelector(".arm-l, .d-arm-l"),
    armR: el.querySelector(".arm-r, .d-arm-r"),
    legL: el.querySelector(".leg-l, .d-leg-l"),
    legR: el.querySelector(".leg-r, .d-leg-r"),
    blobs: [...el.querySelectorAll<SVGGElement>("[data-blob]")],
  };
  parts.set(el, next);
  return next;
}

function tick(now: number) {
  const time = now / 1000;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  nodes.forEach((el) => {
    let state = springs.get(el);
    if (!state) {
      state = {
        cur: [0, 0, 0, 4, -4, 0],
        vel: [0, 0, 0, 0, 0, 0],
        blob: Array(12).fill(0),
        bvel: Array(12).fill(0),
      };
      springs.set(el, state);
    }
    const target = goal(el, time);
    const [k, damp] = springTune(el);
    for (let i = 0; i < 6; i += 1) {
      const acc = (target[i] - state.cur[i]) * k - state.vel[i] * damp;
      state.vel[i] += acc * dt;
      state.cur[i] += state.vel[i] * dt;
    }
    const [breath, sway, head, armL, armR, lean] = state.cur;
    const rig = readParts(el);
    const density = el.dataset.motion === "density";
    rig.torso?.setAttribute(
      "transform",
      density
        ? `translate(0 ${(-breath * 1.2).toFixed(2)}) rotate(${(lean * 0.35 + sway * 0.45).toFixed(2)} 80 72)`
        : `translate(0 ${(-breath * 1.5).toFixed(2)}) rotate(${(lean * 0.45 + sway * 0.9).toFixed(2)} 40 90)`,
    );
    rig.head?.setAttribute(
      "transform",
      density
        ? `rotate(${(head * 0.45).toFixed(2)} 80 40)`
        : `translate(0 ${(-breath * 0.5).toFixed(2)}) rotate(${head.toFixed(2)} 40 54)`,
    );
    rig.armL?.setAttribute("transform", `rotate(${armL.toFixed(2)} ${density ? "70 50" : "27 64"})`);
    rig.armR?.setAttribute("transform", `rotate(${armR.toFixed(2)} ${density ? "90 50" : "53 64"})`);
    rig.legL?.setAttribute("transform", `rotate(${(-sway * 0.7).toFixed(2)} ${density ? "76 70" : "34 84"})`);
    rig.legR?.setAttribute("transform", `rotate(${(sway * 0.7).toFixed(2)} ${density ? "84 70" : "46 84"})`);
    if (density) {
      const level = (el.dataset.level ?? "calm") as Level;
      const count = blobCount(level);
      const bk = level === "emergency" ? 14 : 8;
      const bd = level === "calm" ? 6 : 4.4;
      rig.blobs.forEach((blob, index) => {
        const [x, y] = blobHome(level, index, time);
        const px = index * 2;
        const py = px + 1;
        state.bvel[px] += ((x - state.blob[px]) * bk - state.bvel[px] * bd) * dt;
        state.bvel[py] += ((y - state.blob[py]) * bk - state.bvel[py] * bd) * dt;
        state.blob[px] += state.bvel[px] * dt;
        state.blob[py] += state.bvel[py] * dt;
        blob.setAttribute("transform", `translate(${state.blob[px].toFixed(1)} ${state.blob[py].toFixed(1)})`);
        blob.setAttribute("opacity", index < count ? "0.88" : "0");
      });
    }
  });
  frame = requestAnimationFrame(tick);
}

function ensure() {
  if (frame || typeof requestAnimationFrame === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  frame = requestAnimationFrame(tick);
}

export function useMotion<T extends SVGElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    nodes.add(el);
    ensure();
    return () => {
      nodes.delete(el);
      springs.delete(el);
      parts.delete(el);
      if (!nodes.size && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
      }
    };
  }, []);
  return ref;
}
