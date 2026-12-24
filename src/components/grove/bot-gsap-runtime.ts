import type { BotPerformanceCue, BotPerformanceState } from "@/lib/grove/bot-choreography";
import { restPerformance } from "@/lib/grove/bot-choreography";
import { ensureGsapClient } from "./gsap-setup";

export type BotStageTargets = {
  actor: HTMLElement | null;
  shadow: HTMLElement | null;
  fx: HTMLElement[];
  emote: HTMLElement | null;
};

export type BotGsapHandle = {
  perf: BotPerformanceState;
  play: (cue: BotPerformanceCue, targets: BotStageTargets, reducedMotion: boolean) => void;
  pause: () => void;
  resume: () => void;
  kill: () => void;
  playing: () => boolean;
};

function applyTweenVars(perf: BotPerformanceState, vars: Record<string, number>) {
  if (vars.squashY != null) perf.squashY = vars.squashY;
  if (vars.hop != null) perf.hop = vars.hop;
  if (vars.headAngle != null) perf.headAngle = vars.headAngle;
  if (vars.lookX != null) perf.lookX = vars.lookX;
  if (vars.lookY != null) perf.lookY = vars.lookY;
  if (vars.wingBoost != null) perf.wingBoost = vars.wingBoost;
  if (vars.blink != null) perf.blink = vars.blink;
  if (vars.pinScale != null) perf.pinScale = vars.pinScale;
  if (vars.dx != null) perf.dx = vars.dx;
  if (vars.dy != null) perf.dy = vars.dy;
  if (vars.scaleX != null) perf.scaleX = vars.scaleX;
  if (vars.scaleY != null) perf.scaleY = vars.scaleY;
  if (vars.rotation != null) perf.rotation = vars.rotation;
  if (vars.shadowScale != null) perf.shadowScale = vars.shadowScale;
  if (vars.shadowOpacity != null) perf.shadowOpacity = vars.shadowOpacity;
  if (vars.fx != null) perf.fx = vars.fx;
  if (vars.sec0 != null) perf.sec0 = vars.sec0;
  if (vars.sec1 != null) perf.sec1 = vars.sec1;
  if (vars.sec2 != null) perf.sec2 = vars.sec2;
  perf.secondary = [perf.sec0, perf.sec1, perf.sec2];
}

export function createBotGsapHandle(): BotGsapHandle | null {
  const gsap = ensureGsapClient();
  if (!gsap) return null;
  const perf = restPerformance();
  let timeline: gsap.core.Timeline | null = null;
  const resetStage = (targets: BotStageTargets) => {
    if (targets.actor) gsap.set(targets.actor, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 });
    if (targets.shadow) gsap.set(targets.shadow, { scaleX: 1, scaleY: 1, opacity: 0.22 });
    for (const node of targets.fx) gsap.set(node, { x: 0, y: 0, scale: 0.4, opacity: 0 });
    if (targets.emote) gsap.set(targets.emote, { y: 6, opacity: 0, scale: 0.92 });
  };

  return {
    perf,
    play(cue, targets, reducedMotion) {
      timeline?.kill();
      Object.assign(perf, restPerformance());
      perf.secondary = [0, 0, 0];
      resetStage(targets);
      const durationScale = reducedMotion ? 0 : 1;
      timeline = gsap.timeline({
        defaults: { overwrite: "auto" },
        onUpdate: () => {
          perf.secondary = [perf.sec0, perf.sec1, perf.sec2];
        },
        onComplete: () => {
          Object.assign(perf, restPerformance());
          perf.secondary = [0, 0, 0];
          resetStage(targets);
        },
      });
      for (const [name, time] of Object.entries(cue.labels)) {
        timeline.addLabel(name, time * (durationScale || 0.001));
      }
      for (const item of cue.tweens) {
        const duration = reducedMotion ? 0 : item.duration;
        if (item.channel === "perf") {
          timeline.to(perf, { ...item.vars, duration, ease: item.ease }, item.at);
          continue;
        }
        if (item.channel === "stage" && targets.actor) {
          const stageVars: Record<string, number | string> = { duration, ease: item.ease };
          if (item.vars.dx != null) stageVars.x = item.vars.dx;
          if (item.vars.dy != null) stageVars.y = item.vars.dy;
          if (item.vars.scaleX != null) stageVars.scaleX = item.vars.scaleX;
          if (item.vars.scaleY != null) stageVars.scaleY = item.vars.scaleY;
          if (item.vars.rotation != null) stageVars.rotation = item.vars.rotation;
          timeline.to(targets.actor, stageVars, item.at);
          timeline.to(perf, { ...item.vars, duration, ease: item.ease }, item.at);
          continue;
        }
        if (item.channel === "shadow" && targets.shadow) {
          const shadowVars: Record<string, number | string> = { duration, ease: item.ease };
          if (item.vars.shadowScale != null) {
            shadowVars.scaleX = item.vars.shadowScale;
            shadowVars.scaleY = item.vars.shadowScale * 0.72;
          }
          if (item.vars.shadowOpacity != null) shadowVars.opacity = item.vars.shadowOpacity;
          timeline.to(targets.shadow, shadowVars, item.at);
          continue;
        }
        if (item.channel === "fx") {
          timeline.to(perf, { fx: item.vars.fx ?? 1, duration, ease: item.ease }, item.at);
        }
      }
      if (!reducedMotion && cue.particle && targets.fx.length > 0) {
        const at = cue.particle.at;
        timeline.add(() => {
          targets.fx.forEach((node, index) => {
            gsap.fromTo(
              node,
              { x: 0, y: 0, scale: 0.35, opacity: 0.95 },
              {
                x: (index - 2.5) * 7,
                y: -10 - index * 3,
                scale: 1,
                opacity: 0,
                duration: 0.42,
                ease: "power2.out",
              },
            );
          });
        }, at);
      }
      if (!reducedMotion && cue.emote && targets.emote) {
        targets.emote.textContent = cue.emote.text;
        timeline.fromTo(
          targets.emote,
          { y: 8, opacity: 0, scale: 0.9 },
          { y: 0, opacity: 1, scale: 1, duration: 0.22, ease: "back.out(1.6)" },
          cue.emote.at,
        );
        timeline.to(targets.emote, { y: -6, opacity: 0, duration: 0.2, ease: "power2.in" }, ">");
      }
    },
    pause() {
      timeline?.pause();
    },
    resume() {
      timeline?.resume();
    },
    kill() {
      timeline?.kill();
      timeline = null;
    },
    playing() {
      return Boolean(timeline?.isActive());
    },
  };
}

export function readPerfSample(perf: BotPerformanceState) {
  applyTweenVars(perf, {});
  return perf;
}
