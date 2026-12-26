import { useGSAP } from "@gsap/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  arriveCueFor,
  departCueFor,
  personalityMotionFor,
  pickTapCue,
  routineCueFor,
  turnCueFor,
  type BotPerformanceState,
} from "@/lib/grove/bot-choreography";
import {
  STATE_CROSSFADE_SEC,
  TINY_ICON_PX,
  buildMesh,
  containFrame,
  criticallyDampedSpring,
  deformPoint,
  deformVertices,
  followDelay,
  getBotRig,
  gridSizeForRenderedPx,
  mapDeformedToPixels,
  mixPoseParams,
  nextBlinkDelay,
  pickTapReaction,
  poseParamsFor,
  precomputeWeights,
  sampleGaitMotion,
  samplePointWeights,
  sampleTapReaction,
  uvToCanvas,
  workingSquint,
  type BotPose,
  type BotRig,
  type BotTapReaction,
  type ContainFrame,
  type DeformParams,
  type MeshGrid,
  type PoseParams,
  type RigWeights,
  type SpringState,
} from "@/lib/grove/bot-rigs";
import {
  beginBotTap,
  createBotRoam,
  gaitProfileFor,
  settleBotRoam,
  stepBotRoam,
  type BotRoamActor,
  type BotRoamMode,
  type BotRoamStage,
} from "@/lib/grove/bot-roam";
import {
  alignedWalkDrawRect,
  botWalkClipFor,
  botWalkSheetSrc,
  crossfadeToward,
  hoverFlightLiftTarget,
  hoverWalkOverflowPad,
  HOVER_FLIGHT_EASE_SEC,
  roamSpeedRatio,
  shouldHoldWalkUntilLoopBoundary,
  shouldPlayWalkSheet,
  spriteFrameIndex,
  spriteFrameSourceRect,
  spriteSheetClipForMode,
  spriteSheetPlaybackFps,
  usesPersistentFlightSheet,
  walkSheetLocalFlip,
  type BotSpriteClipConfig,
} from "@/lib/grove/bot-spritesheets";
import { createBotGsapHandle, readPerfSample, type BotGsapHandle, type BotStageTargets } from "./bot-gsap-runtime";
import { ensureGsapClient, gsap } from "./gsap-setup";
import { blitLayeredRig, loadLayeredImages, type LayeredImages } from "@/lib/grove/layered-draw";
import { createLayeredMotion, stepLayeredMotion, type LayeredMotion } from "@/lib/grove/layered-pose";
import { isLayeredPilot, layeredRigFor, type LayeredPilotId } from "@/lib/grove/layered-rig";
import type { MotionState } from "@/lib/grove/motion-machine";

type FluidBotCanvasProps = {
  src: string;
  characterId: string;
  pose: BotPose;
  className?: string;
  personality?: string;
  roamStage?: BotRoamStage;
};

type LoadedSprite = {
  image: HTMLImageElement;
  width: number;
  height: number;
};

type BlinkState = {
  amount: number;
  nextAt: number;
  closing: boolean;
  holdUntil: number;
  doubleBlink: boolean;
};

type ClickState = {
  startedAt: number;
  active: boolean;
  reaction: BotTapReaction | null;
};

type InstanceRuntime = {
  canvas: HTMLCanvasElement;
  overlay: HTMLCanvasElement;
  walkCanvas: HTMLCanvasElement | null;
  walkPad: number;
  host: HTMLElement;
  rig: BotRig;
  pose: BotPose;
  fromPose: BotPose;
  blend: number;
  personality: string;
  sprite: LoadedSprite | null;
  walkClip: BotSpriteClipConfig | null;
  walkSprite: LoadedSprite | null;
  walkPhase: number;
  walkBlend: number;
  sheetFps: number;
  flightLift: number;
  lastRoamX: number;
  lastRoamY: number;
  mesh: MeshGrid | null;
  weights: RigWeights | null;
  grid: 14 | 20;
  rest: Float32Array;
  deformed: Float32Array;
  pixels: Float32Array;
  visible: boolean;
  reducedMotion: boolean;
  dpr: number;
  cssW: number;
  cssH: number;
  gl: WebGL2RenderingContext | null;
  program: WebGLProgram | null;
  buffers: { pos: WebGLBuffer; uv: WebGLBuffer; idx: WebGLBuffer } | null;
  texture: WebGLTexture | null;
  headAngle: SpringState;
  headTarget: number;
  lookX: SpringState;
  lookY: SpringState;
  torsoLookX: SpringState;
  squash: SpringState;
  hop: SpringState;
  pointerX: number;
  pointerY: number;
  hovering: boolean;
  blink: BlinkState;
  click: ClickState;
  poseParams: PoseParams;
  roamStage: BotRoamStage;
  roam: BotRoamActor;
  tapBlink: number;
  gsapHandle: BotGsapHandle | null;
  lastMode: BotRoamMode;
  lastFacing: 1 | -1;
  lastPose: BotPose;
  xTo: ((value: number) => void) | null;
  yTo: ((value: number) => void) | null;
  shadowXTo: ((value: number) => void) | null;
  layered: LayeredMotion | null;
  layeredImages: LayeredImages | null;
  walkCtx: CanvasRenderingContext2D | null;
  measuredW: number;
  measuredH: number;
  robotEl: HTMLElement | null;
  actorEl: HTMLElement | null;
  shadowEl: HTMLElement | null;
  emoteEl: HTMLElement | null;
  roomW: number;
  roomH: number;
  overlayCtx: CanvasRenderingContext2D | null;
  walkCleared: boolean;
};

const imageCache = new Map<string, Promise<LoadedSprite>>();
const instances = new Set<InstanceRuntime>();
let rafHandle = 0;
let lastTick = 0;
let visibilityBound = false;

function loadSprite(src: string): Promise<LoadedSprite> {
  const cached = imageCache.get(src);
  if (cached) return cached;
  const pending = new Promise<LoadedSprite>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve({ image, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error(`Failed to load ${src}`));
    image.src = src;
  });
  imageCache.set(src, pending);
  return pending;
}

let reducedMotionQuery: MediaQueryList | null = null;

function prefersReducedMotion() {
  if (typeof window === "undefined") return false;
  reducedMotionQuery ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  return reducedMotionQuery.matches;
}

function deviceDpr() {
  return Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 2);
}

function personalityScale(personality: string | undefined) {
  if (personality === "energetic") return 1.22;
  if (personality === "calm") return 0.78;
  if (personality === "precise") return 0.9;
  return 1;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext) {
  const vs = compileShader(
    gl,
    gl.VERTEX_SHADER,
    `#version 300 es
    in vec2 a_pos;
    in vec2 a_uv;
    uniform vec2 u_resolution;
    out vec2 v_uv;
    void main() {
      vec2 clip = (a_pos / u_resolution) * 2.0 - 1.0;
      gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
      v_uv = a_uv;
    }`,
  );
  const fs = compileShader(
    gl,
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    uniform sampler2D u_tex;
    out vec4 outColor;
    void main() {
      outColor = texture(u_tex, v_uv);
    }`,
  );
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function ensureGl(runtime: InstanceRuntime) {
  if (runtime.gl && runtime.program) return true;
  const gl = runtime.canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) return false;
  const program = createProgram(gl);
  if (!program) return false;
  const pos = gl.createBuffer();
  const uv = gl.createBuffer();
  const idx = gl.createBuffer();
  if (!pos || !uv || !idx) return false;
  runtime.gl = gl;
  runtime.program = program;
  runtime.buffers = { pos, uv, idx };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return true;
}

function uploadTexture(runtime: InstanceRuntime) {
  const gl = runtime.gl;
  const sprite = runtime.sprite;
  if (!gl || !sprite) return;
  if (!runtime.texture) runtime.texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, runtime.texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite.image);
}

function bindMesh(runtime: InstanceRuntime) {
  const gl = runtime.gl;
  const mesh = runtime.mesh;
  const buffers = runtime.buffers;
  if (!gl || !mesh || !buffers) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uv);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
}

function drawWebGl(runtime: InstanceRuntime) {
  const gl = runtime.gl;
  const program = runtime.program;
  const buffers = runtime.buffers;
  const mesh = runtime.mesh;
  if (!gl || !program || !buffers || !mesh || !runtime.texture) return false;
  const width = runtime.canvas.width;
  const height = runtime.canvas.height;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);
  const posLoc = gl.getAttribLocation(program, "a_pos");
  const uvLoc = gl.getAttribLocation(program, "a_uv");
  const resLoc = gl.getUniformLocation(program, "u_resolution");
  gl.uniform2f(resLoc, width, height);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.pos);
  gl.bufferData(gl.ARRAY_BUFFER, runtime.pixels, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uv);
  gl.enableVertexAttribArray(uvLoc);
  gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idx);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, runtime.texture);
  gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  return true;
}

function expandPoint(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, px: number, py: number) {
  const mx = (ax + bx + cx) / 3;
  const my = (ay + by + cy) / 3;
  const dx = px - mx;
  const dy = py - my;
  const len = Math.hypot(dx, dy) || 1;
  return { x: px + (dx / len) * 0.5, y: py + (dy / len) * 0.5 };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number,
) {
  const e0 = expandPoint(dx0, dy0, dx1, dy1, dx2, dy2, dx0, dy0);
  const e1 = expandPoint(dx0, dy0, dx1, dy1, dx2, dy2, dx1, dy1);
  const e2 = expandPoint(dx0, dy0, dx1, dy1, dx2, dy2, dx2, dy2);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(e0.x, e0.y);
  ctx.lineTo(e1.x, e1.y);
  ctx.lineTo(e2.x, e2.y);
  ctx.closePath();
  ctx.clip();
  const denom = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
  if (Math.abs(denom) < 1e-6) {
    ctx.restore();
    return;
  }
  const m11 = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) / denom;
  const m12 = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) / denom;
  const m21 = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) / denom;
  const m22 = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) / denom;
  const dx = (dx0 * (sx1 * sy2 - sx2 * sy1) + dx1 * (sx2 * sy0 - sx0 * sy2) + dx2 * (sx0 * sy1 - sx1 * sy0)) / denom;
  const dy = (dy0 * (sx1 * sy2 - sx2 * sy1) + dy1 * (sx2 * sy0 - sx0 * sy2) + dy2 * (sx0 * sy1 - sx1 * sy0)) / denom;
  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

function drawMesh2d(runtime: InstanceRuntime, ctx: CanvasRenderingContext2D, frame: ContainFrame) {
  const mesh = runtime.mesh;
  const sprite = runtime.sprite;
  if (!mesh || !sprite) return;
  const { indices, uvs } = mesh;
  const pixels = runtime.pixels;
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i]!;
    const ib = indices[i + 1]!;
    const ic = indices[i + 2]!;
    drawTexturedTriangle(
      ctx,
      sprite.image,
      uvs[ia * 2]! * sprite.width,
      uvs[ia * 2 + 1]! * sprite.height,
      uvs[ib * 2]! * sprite.width,
      uvs[ib * 2 + 1]! * sprite.height,
      uvs[ic * 2]! * sprite.width,
      uvs[ic * 2 + 1]! * sprite.height,
      pixels[ia * 2]!,
      pixels[ia * 2 + 1]!,
      pixels[ib * 2]!,
      pixels[ib * 2 + 1]!,
      pixels[ic * 2]!,
      pixels[ic * 2 + 1]!,
    );
  }
  void frame;
}

function deformedEye(runtime: InstanceRuntime, eye: BotRig["eyes"]["left"], params: DeformParams, frame: ContainFrame) {
  const weights = samplePointWeights(runtime.rig, eye.cx, eye.cy);
  const point = deformPoint(runtime.rig, eye.cx, eye.cy, weights, params);
  const canvas = uvToCanvas(point.u, point.v, frame);
  return {
    x: canvas.x,
    y: canvas.y,
    rx: eye.rx * frame.drawW,
    ry: eye.ry * frame.drawH,
    angle: (eye.angleDeg * Math.PI) / 180 + params.headAngle * weights.head,
  };
}

function drawEyelid(
  ctx: CanvasRenderingContext2D,
  eye: { x: number; y: number; rx: number; ry: number; angle: number },
  blink: number,
  lidColor: string,
  lashColor: string,
) {
  if (blink <= 0.02) return;
  ctx.save();
  ctx.translate(eye.x, eye.y);
  ctx.rotate(eye.angle);
  const lidRy = Math.max(0.6, eye.ry * Math.min(1.15, 0.25 + blink * 0.95));
  const gradient = ctx.createRadialGradient(0, 0, Math.max(0.2, eye.rx * 0.15), 0, 0, Math.max(eye.rx, lidRy) * 1.15);
  gradient.addColorStop(0, lidColor);
  gradient.addColorStop(0.72, lidColor);
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = Math.min(1, 0.35 + blink * 0.75);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(0, 0, eye.rx * 1.12, lidRy, 0, 0, Math.PI * 2);
  ctx.fill();
  if (blink > 0.55) {
    ctx.globalAlpha = Math.min(1, (blink - 0.55) / 0.35);
    ctx.strokeStyle = lashColor;
    ctx.lineWidth = Math.max(0.8, eye.ry * 0.18);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(0, eye.ry * 0.08, eye.rx * 1.05, Math.max(0.7, lidRy * 0.42), 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlasses(
  runtime: InstanceRuntime,
  ctx: CanvasRenderingContext2D,
  params: DeformParams,
  frame: ContainFrame,
) {
  const rings = runtime.rig.eyes.glassesRings;
  const sprite = runtime.sprite;
  if (!runtime.rig.eyes.preserveGlasses || !rings || !sprite) return;
  ctx.save();
  ctx.beginPath();
  for (const ring of rings) {
    const weights = samplePointWeights(runtime.rig, ring.cx, ring.cy);
    const center = deformPoint(runtime.rig, ring.cx, ring.cy, weights, params);
    const canvas = uvToCanvas(center.u, center.v, frame);
    const radius = ring.r * ((frame.drawW + frame.drawH) / 2);
    const width = Math.max(1.1, ring.w * ((frame.drawW + frame.drawH) / 2) * 2.4);
    ctx.moveTo(canvas.x + radius + width, canvas.y);
    ctx.arc(canvas.x, canvas.y, radius + width, 0, Math.PI * 2);
    ctx.moveTo(canvas.x + Math.max(0.4, radius - width), canvas.y);
    ctx.arc(canvas.x, canvas.y, Math.max(0.4, radius - width), 0, Math.PI * 2, true);
  }
  ctx.clip("evenodd");
  drawMesh2d(runtime, ctx, frame);
  ctx.restore();
}

function updateBlink(runtime: InstanceRuntime, now: number, dt: number, breath: number) {
  const pose = runtime.pose;
  if (pose === "sleeping") {
    runtime.blink.amount = 1 + Math.sin(now * 0.7) * 0.02 * (0.5 + 0.5 * breath);
    return runtime.blink.amount;
  }
  if (pose === "working") {
    const squint = workingSquint(now);
    if (now >= runtime.blink.nextAt && !runtime.blink.closing) {
      runtime.blink.closing = true;
      runtime.blink.holdUntil = now + 0.08;
    }
    if (runtime.blink.closing) {
      runtime.blink.amount = Math.min(1, runtime.blink.amount + dt * 10);
      if (runtime.blink.amount >= 0.98 && now >= runtime.blink.holdUntil) runtime.blink.closing = false;
    } else if (runtime.blink.amount > squint) {
      runtime.blink.amount = Math.max(squint, runtime.blink.amount - dt * 8);
      if (runtime.blink.amount <= squint + 0.01) runtime.blink.nextAt = now + 3.4 + Math.random() * 2.8;
    } else {
      runtime.blink.amount = squint;
    }
    return runtime.blink.amount;
  }
  if (now >= runtime.blink.nextAt && !runtime.blink.closing && runtime.blink.amount < 0.05) {
    runtime.blink.closing = true;
    runtime.blink.holdUntil = now + 0.07;
    runtime.blink.doubleBlink = Math.random() < 0.18;
  }
  if (runtime.blink.closing) {
    runtime.blink.amount = Math.min(1, runtime.blink.amount + dt * 12);
    if (runtime.blink.amount >= 0.99 && now >= runtime.blink.holdUntil) runtime.blink.closing = false;
  } else if (runtime.blink.amount > 0) {
    runtime.blink.amount = Math.max(0, runtime.blink.amount - dt * 10);
    if (runtime.blink.amount <= 0.001) {
      if (runtime.blink.doubleBlink) {
        runtime.blink.doubleBlink = false;
        runtime.blink.nextAt = now + 0.12;
      } else {
        runtime.blink.nextAt = now + nextBlinkDelay();
      }
    }
  }
  return runtime.blink.amount;
}

function currentTapSample(runtime: InstanceRuntime, now: number) {
  if (runtime.gsapHandle?.playing()) {
    const perf = readPerfSample(runtime.gsapHandle.perf);
    runtime.tapBlink = perf.blink;
    return perf;
  }
  if (!runtime.click.active || !runtime.click.reaction) return null;
  const elapsed = now - runtime.click.startedAt;
  if (elapsed >= runtime.click.reaction.durationSec) {
    runtime.click.active = false;
    runtime.tapBlink = 0;
    return null;
  }
  return sampleTapReaction(runtime.click.reaction, elapsed);
}

function stageTargets(runtime: InstanceRuntime): BotStageTargets {
  const robot = runtime.host.closest<HTMLElement>(".robot");
  return {
    actor: robot?.querySelector<HTMLElement>(".robot-flourish") ?? null,
    shadow: robot?.querySelector<HTMLElement>(".robot-shadow") ?? null,
    fx: [...(robot?.querySelectorAll<HTMLElement>(".robot-fx i") ?? [])],
    emote: robot?.querySelector<HTMLElement>(".robot-emote") ?? null,
  };
}

function playCue(runtime: InstanceRuntime, cue: ReturnType<typeof pickTapCue>) {
  if (!runtime.gsapHandle || runtime.reducedMotion) return;
  runtime.gsapHandle.play(cue, stageTargets(runtime), runtime.reducedMotion);
}

function syncChoreography(runtime: InstanceRuntime) {
  const mode = runtime.roam.mode;
  const facing = runtime.roam.facing;
  if (facing !== runtime.lastFacing) {
    playCue(runtime, turnCueFor(runtime.roam.characterId));
    runtime.lastFacing = facing;
  }
  if (mode !== runtime.lastMode) {
    if (mode === "anticipate") playCue(runtime, departCueFor(runtime.roam.characterId));
    if (mode === "inspect" || (runtime.lastMode === "roam" && (mode === "idle" || mode === "work"))) {
      playCue(runtime, arriveCueFor(runtime.roam.characterId));
    }
    if (mode === "work") playCue(runtime, routineCueFor(runtime.roam.characterId));
    if (mode === "inspect" && runtime.roam.emote) {
      const emote = stageTargets(runtime).emote;
      if (emote) emote.textContent = runtime.roam.emote;
    }
    runtime.lastMode = mode;
  }
  if (runtime.pose !== runtime.lastPose) {
    if (runtime.pose === "working") playCue(runtime, routineCueFor(runtime.roam.characterId));
    runtime.lastPose = runtime.pose;
  }
}

function applyRoamPresentation(runtime: InstanceRuntime) {
  const robot = runtime.robotEl ?? runtime.host.closest<HTMLElement>(".robot");
  if (!robot) return;
  runtime.robotEl = robot;
  const actor = runtime.roam;
  const profile = gaitProfileFor(actor.characterId);
  robot.dataset.roam = runtime.roamStage;
  robot.dataset.botX = actor.x.toFixed(2);
  robot.dataset.botY = actor.y.toFixed(2);
  robot.dataset.facing = actor.facing === 1 ? "right" : "left";
  robot.dataset.gait = profile.gait;
  robot.dataset.roamMode = actor.mode;
  robot.dataset.tap = runtime.click.reaction?.id ?? "";
  robot.style.setProperty("--bot-facing", String(actor.facing));
  robot.style.setProperty("--bot-lift", actor.hopLift.toFixed(3));
  robot.dataset.inspect = actor.inspectKind ?? "";
  robot.dataset.landmark = actor.landmarkId ?? "";
  const emote = runtime.emoteEl ?? robot.querySelector<HTMLElement>(".robot-emote");
  runtime.emoteEl = emote;
  if (emote && actor.mode !== "tap") {
    if (actor.emote) {
      emote.textContent = actor.emote;
      emote.dataset.open = "1";
    } else if (!runtime.gsapHandle?.playing()) {
      emote.dataset.open = "0";
    }
  }
  const actorEl = runtime.actorEl ?? robot.querySelector<HTMLElement>(".robot-actor");
  runtime.actorEl = actorEl;
  if (runtime.roamStage === "room" && actorEl) {
    const roomW = runtime.roomW || 1;
    const roomH = runtime.roomH || 1;
    const xPx = (actor.x / 100) * roomW;
    const strideLift = runtime.walkBlend > 0.55 ? 0 : actor.hopLift;
    const yPx = profile.aerial
      ? (actor.y / 100) * roomH - roomH * 0.5 - runtime.flightLift * roomH * 0.045
      : -strideLift * roomH * 0.08;
    if (runtime.layered) {
      actorEl.style.transform = `translate(${Math.round(xPx)}px, ${Math.round(yPx)}px)`;
    } else {
      if (!runtime.xTo && runtime.gsapHandle) {
        runtime.xTo = gsap.quickTo(actorEl, "x", { duration: 0.18, ease: "power2.out" });
        runtime.yTo = gsap.quickTo(actorEl, "y", { duration: 0.18, ease: "power2.out" });
      }
      runtime.xTo?.(xPx);
      runtime.yTo?.(yPx);
      gsap.set(actorEl, { scaleX: actor.facing });
    }
    robot.style.setProperty("--bot-x", `${actor.x.toFixed(2)}%`);
    robot.style.setProperty("--bot-y", `${actor.y.toFixed(2)}%`);
    robot.style.setProperty("--bot-bottom", profile.aerial ? "auto" : "8%");
    robot.dataset.aerial = profile.aerial ? "1" : "0";
    actorEl.style.setProperty("--bot-facing", String(actor.facing));
  } else if (runtime.roamStage === "chip") {
    robot.style.setProperty("--bot-dx", "0px");
    robot.style.setProperty("--bot-dy", "0px");
  } else {
    const dx = (actor.x - 50) * (runtime.roamStage === "portrait" ? 0.72 : 0.58);
    const strideLift = runtime.walkBlend > 0.55 ? 0 : actor.hopLift;
    const dy =
      -strideLift * runtime.cssH * 0.12 +
      (profile.aerial ? (50 - actor.y) * 0.28 - runtime.flightLift * runtime.cssH * 0.06 : 0);
    robot.style.setProperty("--bot-dx", `${dx.toFixed(2)}px`);
    robot.style.setProperty("--bot-dy", `${dy.toFixed(2)}px`);
  }
}

function updateShadow(runtime: InstanceRuntime, hop: number) {
  const robot = runtime.robotEl ?? runtime.host.closest<HTMLElement>(".robot");
  runtime.robotEl = robot;
  const shadow = runtime.shadowEl ?? robot?.querySelector<HTMLElement>(".robot-shadow") ?? null;
  runtime.shadowEl = shadow;
  if (!shadow) return;
  const strideLift = runtime.walkBlend > 0.55 ? 0 : runtime.roam.hopLift;
  const lift = Math.max(0, hop) * 180 + strideLift * 18;
  const scale = Math.max(0.62, 1 - lift * 0.045);
  const opacity = Math.max(0.08, 0.22 - lift * 0.018);
  const perf = runtime.gsapHandle?.perf;
  const shadowScale = scale * (perf?.shadowScale ?? 1);
  const shadowOpacity = Math.min(opacity, perf?.shadowOpacity ?? opacity);
  if (runtime.roamStage === "room") {
    const roomW = runtime.roomW || 1;
    const xPx = (runtime.roam.x / 100) * roomW;
    const altitude = runtime.rig.hovering ? Math.max(0, 70 - runtime.roam.y) : runtime.roam.hopLift * 18;
    const altitudeScale = Math.max(0.55, 1 - altitude * 0.012);
    if (runtime.layered) {
      shadow.style.transform = `translateX(calc(-50% + ${Math.round(xPx)}px)) scale(${(shadowScale * altitudeScale).toFixed(3)}, ${((0.72 + shadowScale * 0.28) * altitudeScale).toFixed(3)})`;
    } else {
      if (!runtime.shadowXTo) runtime.shadowXTo = gsap.quickTo(shadow, "x", { duration: 0.18, ease: "power2.out" });
      runtime.shadowXTo(xPx);
      shadow.style.transform = `translateX(-50%) scale(${(shadowScale * altitudeScale).toFixed(3)}, ${((0.72 + shadowScale * 0.28) * altitudeScale).toFixed(3)})`;
    }
  } else {
    shadow.style.transform = `translateX(-50%) scale(${shadowScale.toFixed(3)}, ${(0.72 + shadowScale * 0.28).toFixed(3)})`;
  }
  shadow.style.opacity = shadowOpacity.toFixed(3);
}

function ensureMesh(runtime: InstanceRuntime, size: number) {
  const grid = gridSizeForRenderedPx(size);
  if (runtime.mesh && runtime.grid === grid && runtime.weights) return;
  runtime.grid = grid;
  runtime.mesh = buildMesh(grid);
  runtime.weights = precomputeWeights(runtime.rig, runtime.mesh.uvs);
  runtime.rest = runtime.mesh.uvs;
  runtime.deformed = new Float32Array(runtime.mesh.uvs.length);
  runtime.pixels = new Float32Array(runtime.mesh.uvs.length);
  if (runtime.gl) bindMesh(runtime);
}

function resizeRuntime(runtime: InstanceRuntime) {
  if (runtime.measuredW <= 0 || runtime.measuredH <= 0) {
    const rect = runtime.host.getBoundingClientRect();
    runtime.measuredW = rect.width;
    runtime.measuredH = rect.height;
  }
  const cssW = Math.max(1, runtime.measuredW);
  const cssH = Math.max(1, runtime.measuredH);
  const dpr = deviceDpr();
  runtime.cssW = cssW;
  runtime.cssH = cssH;
  runtime.dpr = dpr;
  const pixelW = Math.max(1, Math.round(cssW * dpr));
  const pixelH = Math.max(1, Math.round(cssH * dpr));
  const walkPad = runtime.rig.hovering || runtime.layered ? hoverWalkOverflowPad(cssW, cssH) : 0;
  runtime.walkPad = walkPad;
  const walkCssW = cssW + walkPad * 2;
  const walkCssH = cssH + walkPad * 2;
  const walkPixelW = Math.max(1, Math.round(walkCssW * dpr));
  const walkPixelH = Math.max(1, Math.round(walkCssH * dpr));
  if (runtime.canvas.width !== pixelW || runtime.canvas.height !== pixelH) {
    runtime.canvas.width = pixelW;
    runtime.canvas.height = pixelH;
    runtime.overlay.width = pixelW;
    runtime.overlay.height = pixelH;
  }
  if (runtime.walkCanvas && (runtime.walkCanvas.width !== walkPixelW || runtime.walkCanvas.height !== walkPixelH)) {
    runtime.walkCanvas.width = walkPixelW;
    runtime.walkCanvas.height = walkPixelH;
  }
  runtime.canvas.style.width = `${cssW}px`;
  runtime.canvas.style.height = `${cssH}px`;
  runtime.overlay.style.width = `${cssW}px`;
  runtime.overlay.style.height = `${cssH}px`;
  if (runtime.walkCanvas) {
    runtime.walkCanvas.style.left = `${-walkPad}px`;
    runtime.walkCanvas.style.top = `${-walkPad}px`;
    runtime.walkCanvas.style.right = "auto";
    runtime.walkCanvas.style.bottom = "auto";
    runtime.walkCanvas.style.width = `${walkCssW}px`;
    runtime.walkCanvas.style.height = `${walkCssH}px`;
    runtime.walkCanvas.style.maxWidth = "none";
    runtime.walkCanvas.style.maxHeight = "none";
  }
  if (!runtime.layered) ensureMesh(runtime, Math.min(cssW, cssH));
}

function drawWalkSheet(runtime: InstanceRuntime) {
  const canvas = runtime.walkCanvas;
  const sprite = runtime.walkSprite;
  const clip = runtime.walkClip;
  if (!canvas || !sprite || !clip) return;
  if (!runtime.walkCtx) runtime.walkCtx = canvas.getContext("2d");
  const ctx = runtime.walkCtx;
  if (!ctx) return;
  const frame = spriteFrameIndex(runtime.walkPhase, 1, clip.frames);
  const source = spriteFrameSourceRect(clip, frame);
  const drawClip = spriteSheetClipForMode(runtime.roam.characterId, runtime.roam.mode) ?? clip;
  const dest = alignedWalkDrawRect({
    canvasW: runtime.cssW,
    canvasH: runtime.cssH,
    characterId: runtime.roam.characterId,
    clip: drawClip,
  });
  const dpr = runtime.dpr;
  const pad = runtime.walkPad;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, runtime.cssW + pad * 2, runtime.cssH + pad * 2);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const flip = walkSheetLocalFlip(clip.naturalFacing);
  ctx.save();
  ctx.translate(pad, pad);
  if (flip < 0) {
    ctx.translate(runtime.cssW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sprite.image, source.sx, source.sy, source.sw, source.sh, dest.dx, dest.dy, dest.dw, dest.dh);
  ctx.restore();
  runtime.host.dataset.walkFrame = String(frame);
}

function applyWalkCrossfade(runtime: InstanceRuntime) {
  const walkOpacity = runtime.walkBlend;
  const rigOpacity = 1 - runtime.walkBlend;
  runtime.canvas.style.opacity = String(rigOpacity);
  runtime.overlay.style.opacity = String(rigOpacity);
  if (runtime.walkCanvas) runtime.walkCanvas.style.opacity = String(walkOpacity);
  runtime.host.dataset.spriteLocomotion = walkOpacity > 0.5 ? "walk" : "rig";
}

function desiredPilotState(runtime: InstanceRuntime): MotionState {
  if (runtime.roam.mode === "tap" || runtime.click.active) return "react_urgent";
  if (runtime.roam.mode === "turn") return "turn";
  if (runtime.roam.mode === "anticipate" || runtime.roam.mode === "roam") return "walk";
  if (runtime.roam.mode === "inspect") return "arrive";
  if (runtime.pose === "working" || runtime.roam.mode === "work") return "work";
  return "idle";
}

function tickLayeredPilot(runtime: InstanceRuntime, now: number, dt: number) {
  if (!runtime.layered || !runtime.layeredImages || !runtime.walkCanvas) return;
  resizeRuntime(runtime);
  runtime.reducedMotion = prefersReducedMotion();
  if (runtime.reducedMotion) {
    runtime.roam = settleBotRoam(runtime.roam, { pose: runtime.pose, reducedMotion: true, now: now * 1000 });
  } else {
    runtime.roam = stepBotRoam(runtime.roam, dt * 1000, {
      pose: runtime.pose,
      reducedMotion: false,
      now: now * 1000,
    });
  }
  const roomW = runtime.roomW || runtime.cssW;
  const travelPct = Math.hypot(runtime.roam.x - runtime.lastRoamX, runtime.roam.y - runtime.lastRoamY);
  const travelPx = (travelPct / 100) * roomW;
  runtime.lastRoamX = runtime.roam.x;
  runtime.lastRoamY = runtime.roam.y;
  const rig = layeredRigFor(runtime.layered.id);
  const scale = Math.min((runtime.cssW * 0.92) / rig.assembledSize.width, (runtime.cssH * 0.96) / rig.assembledSize.height);
  const stridePx = rig.flying ? Math.max(18, runtime.cssH * 0.7) : Math.max(16, 210 * scale);
  const speed = dt > 0 ? travelPx / dt : 0;
  const turnMs = personalityMotionFor(runtime.layered.id).turnMs;
  if (runtime.click.active && now - runtime.click.startedAt > 0.45) runtime.click.active = false;
  runtime.layered = stepLayeredMotion(
    runtime.layered,
    {
      desired: desiredPilotState(runtime),
      facing: runtime.roam.facing,
      speed,
      travelPx,
      stridePx,
      drawScale: scale,
      turnMs,
      reducedMotion: runtime.reducedMotion,
      now,
      tap: runtime.click.active || runtime.roam.mode === "tap",
    },
    dt,
  );
  const canvas = runtime.walkCanvas;
  if (!runtime.walkCtx) runtime.walkCtx = canvas.getContext("2d");
  const ctx = runtime.walkCtx;
  if (ctx) {
    blitLayeredRig(ctx, runtime.layered, runtime.layeredImages, runtime.cssW, runtime.cssH, runtime.walkPad, runtime.dpr);
  }
  runtime.canvas.style.opacity = "0";
  runtime.overlay.style.opacity = "0";
  canvas.style.opacity = "1";
  runtime.host.dataset.spriteLocomotion = "layered";
  runtime.host.dataset.motionState = runtime.layered.machine.state;
  runtime.host.dataset.cycleVariant = String(runtime.layered.variant);
  runtime.host.dataset.walkFrame = runtime.layered.footfall ? "footfall" : "";
  runtime.walkBlend = 1;
  applyRoamPresentation(runtime);
  updateShadow(runtime, runtime.layered.rootY < 0 ? 0.2 : 0);
}

function tickInstance(runtime: InstanceRuntime, now: number, dt: number) {
  if (runtime.layered && runtime.layeredImages) {
    if (!runtime.visible) return;
    tickLayeredPilot(runtime, now, dt);
    return;
  }
  if (!runtime.visible || runtime.reducedMotion || !runtime.sprite || !runtime.mesh || !runtime.weights) return;
  resizeRuntime(runtime);
  if (runtime.blend < 1) runtime.blend = Math.min(1, runtime.blend + dt / STATE_CROSSFADE_SEC);
  const mixed = mixPoseParams(poseParamsFor(runtime.fromPose), poseParamsFor(runtime.pose), runtime.blend);
  runtime.poseParams = mixed;
  const pace = personalityScale(runtime.personality);
  const t = now * pace;
  runtime.roam = stepBotRoam(runtime.roam, dt * 1000, {
    pose: runtime.pose,
    reducedMotion: runtime.reducedMotion,
    now: now * 1000,
  });
  const travel = Math.hypot(runtime.roam.x - runtime.lastRoamX, runtime.roam.y - runtime.lastRoamY);
  runtime.lastRoamX = runtime.roam.x;
  runtime.lastRoamY = runtime.roam.y;
  const playWalk = shouldPlayWalkSheet({
    characterId: runtime.roam.characterId,
    mode: runtime.roam.mode,
    sheetLoaded: Boolean(runtime.walkSprite && runtime.walkClip),
    reducedMotion: runtime.reducedMotion,
    roamStage: runtime.roamStage,
    sizePx: Math.min(runtime.cssW, runtime.cssH),
    fluid: true,
  });
  const persistentFlight = usesPersistentFlightSheet(runtime.roam.characterId);
  const holdWalk = Boolean(
    runtime.walkClip &&
      shouldHoldWalkUntilLoopBoundary({
        characterId: runtime.roam.characterId,
        wantWalk: playWalk,
        walkBlend: runtime.walkBlend,
        walkPhase: runtime.walkPhase,
        frames: runtime.walkClip.frames,
      }),
  );
  if (persistentFlight) {
    runtime.walkBlend = playWalk ? 1 : 0;
    runtime.flightLift = crossfadeToward(
      runtime.flightLift,
      playWalk ? hoverFlightLiftTarget(runtime.roam.mode) : 0,
      dt,
      HOVER_FLIGHT_EASE_SEC,
    );
  } else {
    runtime.flightLift = 0;
    runtime.walkBlend = holdWalk ? 1 : crossfadeToward(runtime.walkBlend, playWalk ? 1 : 0, dt);
  }
  const animateSheet = Boolean(runtime.walkClip && runtime.walkSprite && (playWalk || holdWalk || runtime.walkBlend > 0.001));
  if (animateSheet && runtime.walkClip) {
    const profileSpeed = gaitProfileFor(runtime.roam.characterId).speed;
    const activeClip = spriteSheetClipForMode(runtime.roam.characterId, runtime.roam.mode) ?? runtime.walkClip;
    const targetFps = spriteSheetPlaybackFps(
      runtime.roam.characterId,
      activeClip,
      runtime.roam.mode,
      roamSpeedRatio(travel, dt, profileSpeed),
    );
    runtime.sheetFps = persistentFlight
      ? crossfadeToward(runtime.sheetFps || targetFps, targetFps, dt, HOVER_FLIGHT_EASE_SEC)
      : targetFps;
    runtime.walkPhase += dt * runtime.sheetFps;
    runtime.walkCleared = false;
    drawWalkSheet(runtime);
  } else if (runtime.walkCanvas && runtime.walkBlend <= 0.001) {
    if (!runtime.walkCleared) {
      if (!runtime.walkCtx) runtime.walkCtx = runtime.walkCanvas.getContext("2d");
      runtime.walkCtx?.setTransform(1, 0, 0, 1, 0, 0);
      runtime.walkCtx?.clearRect(0, 0, runtime.walkCanvas.width, runtime.walkCanvas.height);
      runtime.walkCleared = true;
    }
    runtime.host.dataset.walkFrame = "";
  }
  applyWalkCrossfade(runtime);
  applyRoamPresentation(runtime);
  syncChoreography(runtime);
  if (runtime.walkBlend >= 0.995) {
    updateShadow(runtime, 0);
    return;
  }
  const profile = gaitProfileFor(runtime.roam.characterId);
  const moving = runtime.roam.mode === "roam" || runtime.roam.mode === "sleep";
  const gait = sampleGaitMotion(profile.gait, runtime.roam.gaitPhase, runtime.roam.hopLift, runtime.roam.climb, moving);
  const tap = currentTapSample(runtime, now);
  const livePerf: BotPerformanceState | null = runtime.gsapHandle?.playing() ? readPerfSample(runtime.gsapHandle.perf) : null;
  const breath = Math.sin((t / mixed.breathPeriod) * Math.PI * 2) * mixed.breathAmp;
  const sway = Math.sin((t / mixed.swayPeriod) * Math.PI * 2) * mixed.swayAmp + (moving ? profile.strideLean * runtime.roam.facing : 0);
  const wingPhase =
    t * (runtime.rig.hovering ? 7.4 : runtime.pose === "working" ? 5.2 : 3.4) * (1 + (gait.wingBoost + (tap?.wingBoost ?? 0)) * 0.18);
  criticallyDampedSpring(runtime.squash, livePerf?.squashY ?? tap?.squashY ?? gait.squashY, dt, 16);
  const hoverLift = runtime.rig.hovering
    ? 0.016 + Math.sin(t * 2.1) * 0.01 + Math.max(0, -Math.cos(wingPhase)) * 0.012
    : mixed.hopAmp * Math.max(0, Math.sin(t * 3.1));
  criticallyDampedSpring(runtime.hop, hoverLift + gait.hop + (livePerf?.hop ?? tap?.hop ?? 0) + runtime.roam.hopLift * profile.stepBob, dt, 14);

  const lookTargetX = (runtime.hovering ? Math.max(-0.01, Math.min(0.01, runtime.pointerX * 0.01)) : 0) + (tap?.lookX ?? 0);
  const lookTargetY = (runtime.hovering ? Math.max(-0.01, Math.min(0.01, runtime.pointerY * 0.01)) : 0) + (tap?.lookY ?? 0);
  const headLook = runtime.hovering ? Math.max(-0.052, Math.min(0.052, runtime.pointerX * 0.052)) : 0;
  runtime.headTarget = followDelay(runtime.headTarget, sway * 0.55 + headLook + gait.headAngle + (livePerf?.headAngle ?? tap?.headAngle ?? 0), dt);
  criticallyDampedSpring(runtime.headAngle, runtime.headTarget, dt, 14);
  criticallyDampedSpring(runtime.lookX, lookTargetX, dt, 12);
  criticallyDampedSpring(runtime.lookY, lookTargetY, dt, 12);
  criticallyDampedSpring(runtime.torsoLookX, lookTargetX * 0.4, dt, 10);
  runtime.tapBlink = tap?.blink ?? 0;

  const params: DeformParams = {
    time: t,
    breath,
    sway: sway + runtime.torsoLookX.value * 1.6,
    headAngle: runtime.headAngle.value,
    lookX: runtime.lookX.value,
    lookY: runtime.lookY.value,
    squashY: runtime.squash.value,
    hop: runtime.hop.value,
    secondary: [
      mixed.secondaryAmp * (0.72 + 0.28 * Math.sin(t * 1.35 + 0.2)) + gait.secondary[0] + (livePerf?.secondary[0] ?? tap?.secondary[0] ?? 0),
      mixed.secondaryAmp * (0.68 + 0.32 * Math.sin(t * 1.72 + 1.1)) + gait.secondary[1] + (livePerf?.secondary[1] ?? tap?.secondary[1] ?? 0),
      mixed.secondaryAmp * (0.64 + 0.36 * Math.sin(t * 2.05 + 1.7)) + gait.secondary[2] + (livePerf?.secondary[2] ?? tap?.secondary[2] ?? 0),
    ],
    wingPhase,
    pinScale: livePerf?.pinScale ?? tap?.pinScale ?? gait.pinScale,
  };

  deformVertices(runtime.rig, runtime.rest, runtime.weights, params, runtime.deformed);
  const frame = containFrame(runtime.canvas.width, runtime.canvas.height, runtime.sprite.width, runtime.sprite.height);
  mapDeformedToPixels(runtime.deformed, frame, runtime.pixels);

  const usedGl = ensureGl(runtime) && runtime.texture ? drawWebGl(runtime) : false;
  if (!usedGl) {
    const ctx = runtime.canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, runtime.canvas.width, runtime.canvas.height);
      drawMesh2d(runtime, ctx, frame);
    }
  }

  if (!runtime.overlayCtx) runtime.overlayCtx = runtime.overlay.getContext("2d");
  const overlay = runtime.overlayCtx;
  if (overlay) {
    overlay.setTransform(1, 0, 0, 1, 0, 0);
    overlay.clearRect(0, 0, runtime.overlay.width, runtime.overlay.height);
    const blink = Math.max(updateBlink(runtime, now, dt, breath), runtime.tapBlink);
    drawEyelid(overlay, deformedEye(runtime, runtime.rig.eyes.left, params, frame), blink, runtime.rig.eyes.lidColor, runtime.rig.eyes.lashColor);
    drawEyelid(overlay, deformedEye(runtime, runtime.rig.eyes.right, params, frame), blink, runtime.rig.eyes.lidColor, runtime.rig.eyes.lashColor);
    if (blink > 0.2) drawGlasses(runtime, overlay, params, frame);
  }
  updateShadow(runtime, runtime.hop.value);
}

function loop(nowMs: number) {
  rafHandle = 0;
  if (typeof document !== "undefined" && document.hidden) return;
  const now = nowMs / 1000;
  const dt = Math.min(0.05, lastTick ? now - lastTick : 0.016);
  lastTick = now;
  let anyVisible = false;
  for (const runtime of instances) {
    if (!runtime.visible) {
      runtime.gsapHandle?.pause();
      continue;
    }
    runtime.gsapHandle?.resume();
    anyVisible = true;
    tickInstance(runtime, now, dt);
  }
  if (anyVisible) rafHandle = requestAnimationFrame(loop);
}

function ensureLoop() {
  if (rafHandle || typeof requestAnimationFrame === "undefined") return;
  if (typeof document !== "undefined" && document.hidden) return;
  rafHandle = requestAnimationFrame(loop);
}

function bindVisibility() {
  if (visibilityBound || typeof document === "undefined") return;
  visibilityBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      for (const runtime of instances) runtime.gsapHandle?.pause();
      return;
    }
    for (const runtime of instances) runtime.gsapHandle?.resume();
    ensureLoop();
  });
}

function StaticSprite({ src, className }: { src: string; className?: string }) {
  return <img className={cn("robot-sprite", className)} src={src} alt="" draggable={false} decoding="async" suppressHydrationWarning />;
}

export function FluidBotCanvas({ src, characterId, pose, className, personality, roamStage = "chip" }: FluidBotCanvasProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const walkCanvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<InstanceRuntime | null>(null);
  const walkClip = botWalkClipFor(characterId);
  const walkSrc = botWalkSheetSrc(characterId);
  const [mode, setMode] = useState<"static" | "fluid">("static");
  const [ready, setReady] = useState(false);
  const poseRef = useRef(pose);
  poseRef.current = pose;

  useGSAP(
    () => {
      ensureGsapClient();
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
          allowMotion: "(prefers-reduced-motion: no-preference)",
        },
        () => undefined,
      );
      return () => mm.revert();
    },
    { scope: hostRef },
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = prefersReducedMotion();
    const measure = () => {
      const rect = host.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      const pilot = isLayeredPilot(characterId);
      setMode((!reduced || pilot) && size >= TINY_ICON_PX ? "fluid" : "static");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMedia = () => measure();
    media.addEventListener("change", onMedia);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", onMedia);
    };
  }, []);

  useEffect(() => {
    if (mode !== "fluid") {
      setReady(false);
      return;
    }
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    const walkCanvas = walkCanvasRef.current;
    if (!host || !canvas || !overlay) return;
    const rig = getBotRig(characterId);
    const runtime: InstanceRuntime = {
      canvas,
      overlay,
      walkCanvas,
      walkPad: 0,
      host,
      rig,
      pose: poseRef.current,
      fromPose: poseRef.current,
      blend: 1,
      personality: personality ?? "curious",
      sprite: null,
      walkClip: walkClip ?? null,
      walkSprite: null,
      walkPhase: 0,
      walkBlend: 0,
      sheetFps: 0,
      flightLift: 0,
      lastRoamX: 50,
      lastRoamY: 50,
      mesh: null,
      weights: null,
      grid: 14,
      rest: new Float32Array(0),
      deformed: new Float32Array(0),
      pixels: new Float32Array(0),
      visible: false,
      reducedMotion: prefersReducedMotion(),
      dpr: deviceDpr(),
      cssW: 1,
      cssH: 1,
      gl: null,
      program: null,
      buffers: null,
      texture: null,
      headAngle: { value: 0, velocity: 0 },
      headTarget: 0,
      lookX: { value: 0, velocity: 0 },
      lookY: { value: 0, velocity: 0 },
      torsoLookX: { value: 0, velocity: 0 },
      squash: { value: 1, velocity: 0 },
      hop: { value: 0, velocity: 0 },
      pointerX: 0,
      pointerY: 0,
      hovering: false,
      blink: { amount: poseRef.current === "sleeping" ? 1 : 0, nextAt: 1.2 + Math.random() * 2, closing: false, holdUntil: 0, doubleBlink: false },
      click: { startedAt: 0, active: false, reaction: null },
      poseParams: poseParamsFor(poseRef.current),
      roamStage,
      roam: createBotRoam(characterId, roamStage, poseRef.current, Math.floor(Math.random() * 1000)),
      tapBlink: 0,
      gsapHandle: createBotGsapHandle(),
      lastMode: "idle",
      lastFacing: 1,
      lastPose: poseRef.current,
      xTo: null,
      yTo: null,
      shadowXTo: null,
      layered: isLayeredPilot(characterId) ? createLayeredMotion(characterId, prefersReducedMotion()) : null,
      layeredImages: null,
      walkCtx: null,
      measuredW: 0,
      measuredH: 0,
      robotEl: null,
      actorEl: null,
      shadowEl: null,
      emoteEl: null,
      roomW: 1,
      roomH: 1,
      overlayCtx: null,
      walkCleared: false,
    };
    runtime.lastRoamX = runtime.roam.x;
    runtime.lastRoamY = runtime.roam.y;
    runtimeRef.current = runtime;
    instances.add(runtime);
    bindVisibility();
    resizeRuntime(runtime);
    const gsapCtx = gsap.context(() => undefined, host);

    const sizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      runtime.measuredW = entry.contentRect.width;
      runtime.measuredH = entry.contentRect.height;
    });
    sizeObserver.observe(host);
    const roomObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      runtime.roomW = entry.contentRect.width;
      runtime.roomH = entry.contentRect.height;
    });
    const roomEl = host.closest<HTMLElement>(".robot");
    if (roomEl) {
      runtime.robotEl = roomEl;
      runtime.roomW = roomEl.clientWidth || 1;
      runtime.roomH = roomEl.clientHeight || 1;
      roomObserver.observe(roomEl);
    }
    const io = new IntersectionObserver(
      (entries) => {
        runtime.visible = entries.some((entry) => entry.isIntersecting);
        if (runtime.visible) ensureLoop();
      },
      { rootMargin: "0px" },
    );
    io.observe(host);

    const hoverHost = host.closest("button, a, [data-bot-avatar], .roster-strip-card, .robot") ?? host;
    const onMove = (event: Event) => {
      const pointer = event as PointerEvent;
      const rect = host.getBoundingClientRect();
      runtime.pointerX = ((pointer.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      runtime.pointerY = ((pointer.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      runtime.hovering = true;
    };
    const onLeave = () => {
      runtime.hovering = false;
      runtime.pointerX = 0;
      runtime.pointerY = 0;
    };
    const onClick = () => {
      gsapCtx.add(() => {
        const now = performance.now() / 1000;
        const cue = pickTapCue(characterId, runtime.roam.tapIndex);
        runtime.roam = beginBotTap(runtime.roam, now * 1000, cue.durationSec * 1000);
        runtime.click.reaction = pickTapReaction(characterId, runtime.roam.tapIndex - 1);
        runtime.click.active = true;
        runtime.click.startedAt = now;
        playCue(runtime, cue);
      });
    };
    hoverHost.addEventListener("pointerenter", onMove);
    hoverHost.addEventListener("pointermove", onMove);
    hoverHost.addEventListener("pointerleave", onLeave);
    hoverHost.addEventListener("pointerdown", onClick);

    let cancelled = false;
    host.dataset.walkSheet = walkSrc ? "loading" : "none";
    if (!isLayeredPilot(characterId)) loadSprite(src)
      .then((sprite) => {
        if (cancelled) return;
        runtime.sprite = sprite;
        if (ensureGl(runtime)) {
          uploadTexture(runtime);
          bindMesh(runtime);
        }
        setReady(true);
        ensureLoop();
      })
      .catch(() => {
        runtime.visible = false;
      });
    if (isLayeredPilot(characterId)) {
      const pilotId = characterId as LayeredPilotId;
      const rig = layeredRigFor(pilotId);
      loadLayeredImages(
        pilotId,
        rig.parts.map((part) => part.id),
      )
        .then((images) => {
          if (cancelled) return;
          runtime.layeredImages = images;
          runtime.sprite = runtime.sprite ?? { image: new Image(), width: 1, height: 1 };
          setReady(true);
          ensureLoop();
        })
        .catch(() => {
          runtime.layered = null;
        });
    }
    if (walkSrc && !isLayeredPilot(characterId)) {
      loadSprite(walkSrc)
        .then((sprite) => {
          if (cancelled) return;
          runtime.walkSprite = sprite;
          host.dataset.walkSheet = "ready";
          ensureLoop();
        })
        .catch(() => {
          host.dataset.walkSheet = "failed";
        });
    }

    ensureLoop();
    return () => {
      cancelled = true;
      io.disconnect();
      sizeObserver.disconnect();
      roomObserver.disconnect();
      hoverHost.removeEventListener("pointerenter", onMove);
      hoverHost.removeEventListener("pointermove", onMove);
      hoverHost.removeEventListener("pointerleave", onLeave);
      hoverHost.removeEventListener("pointerdown", onClick);
      instances.delete(runtime);
      runtime.gsapHandle?.kill();
      gsapCtx.revert();
      if (!instances.size && rafHandle) {
        cancelAnimationFrame(rafHandle);
        rafHandle = 0;
        lastTick = 0;
      }
      runtimeRef.current = null;
      if (runtime.gl) {
        if (runtime.texture) runtime.gl.deleteTexture(runtime.texture);
        if (runtime.program) runtime.gl.deleteProgram(runtime.program);
        if (runtime.buffers) {
          runtime.gl.deleteBuffer(runtime.buffers.pos);
          runtime.gl.deleteBuffer(runtime.buffers.uv);
          runtime.gl.deleteBuffer(runtime.buffers.idx);
        }
      }
    };
  }, [mode, src, characterId, personality, roamStage, walkClip, walkSrc]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    if (runtime.pose !== pose) {
      runtime.fromPose = runtime.pose;
      runtime.pose = pose;
      runtime.blend = 0;
      runtime.roam = { ...runtime.roam, pose };
      if (runtime.reducedMotion) {
        runtime.roam = settleBotRoam(runtime.roam, { pose, reducedMotion: true, now: performance.now() });
      }
    }
  }, [pose]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime || !ready) return;
    applyWalkCrossfade(runtime);
  });

  return (
    <span
      ref={hostRef}
      className={cn("fluid-bot", className)}
      data-fluid-bot={characterId}
      data-fluid-mode={mode}
      data-roam-stage={roamStage}
      data-sprite-locomotion="rig"
    >
      {mode === "static" || !ready ? <StaticSprite src={src} /> : null}
      {mode === "fluid" ? (
        <>
          <canvas
            ref={canvasRef}
            className="robot-sprite fluid-bot-mesh"
            aria-hidden="true"
            style={{ opacity: ready ? 1 : 0 }}
          />
          <canvas
            ref={overlayRef}
            className="robot-sprite fluid-bot-overlay"
            aria-hidden="true"
            style={{ opacity: ready ? 1 : 0 }}
          />
          {walkClip ? (
            <canvas
              ref={walkCanvasRef}
              className="robot-sprite fluid-bot-walk"
              aria-hidden="true"
              style={{ opacity: 0 }}
            />
          ) : null}
        </>
      ) : null}
    </span>
  );
}
