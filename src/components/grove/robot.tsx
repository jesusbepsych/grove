import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { botCharacterSrc, resolveBotCharacter } from "@/lib/grove/bot-characters";
import { landmarksFor } from "@/lib/grove/bot-choreography";
import { roamStageForSize, type BotRoamStage } from "@/lib/grove/bot-roam";
import { stageFor } from "@/lib/grove/model";
import type { Bot, BotStatus, FigurePose } from "@/lib/grove/types";
import { FluidBotCanvas } from "./fluid-bot-canvas";

export function Robot({
  bot,
  now,
  status,
  className,
  label,
  room = false,
  roam,
}: {
  bot: Pick<Bot, "role" | "personality" | "createdAt" | "interactions" | "routines" | "discontinued" | "discontinuedAt" | "name"> &
    Partial<Pick<Bot, "id" | "grokId">>;
  now: Date;
  status?: BotStatus | FigurePose;
  className?: string;
  label?: string;
  room?: boolean;
  roam?: BotRoamStage;
}) {
  const stage = stageFor(bot.createdAt, now);
  const pose: FigurePose = status ?? "idle";
  const character = resolveBotCharacter(bot);
  const src = botCharacterSrc(character);
  const hostRef = useRef<HTMLDivElement>(null);
  const [measuredStage, setMeasuredStage] = useState<BotRoamStage>(room ? "room" : roam ?? "chip");

  useEffect(() => {
    if (roam) {
      setMeasuredStage(roam);
      return;
    }
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      const rect = host.getBoundingClientRect();
      setMeasuredStage(roamStageForSize(Math.min(rect.width, rect.height), room));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [roam, room]);

  const roamStage = room ? "room" : (roam ?? measuredStage);
  const landmarks = room ? landmarksFor("room", character.id) : [];

  return (
    <div
      ref={hostRef}
      className={cn("robot", className)}
      data-motion="robot"
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      data-role={bot.role}
      data-name={bot.name}
      data-character={character.id}
      data-mote={character.mote}
      data-room={room ? "1" : undefined}
      data-roam={roamStage}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
      style={{
        ["--robot-mote" as string]: character.moteColor,
        ["--robot-aura" as string]: character.auraColor,
      }}
    >
      {room ? <span className="robot-stage" aria-hidden="true" /> : null}
      {room ? (
        <span className="robot-landmarks" aria-hidden="true">
          {landmarks.map((landmark) => (
            <i key={landmark.id} data-landmark={landmark.id} style={{ left: `${landmark.x}%`, top: `${landmark.y}%` }} />
          ))}
        </span>
      ) : null}
      {stage === "legend" ? <span className="robot-halo" aria-hidden="true" /> : null}
      <span className="robot-aura" aria-hidden="true" />
      <span className="robot-shadow" aria-hidden="true" />
      <span className="robot-actor">
        <span className="robot-flourish">
          <FluidBotCanvas
            src={src}
            characterId={character.id}
            pose={pose}
            personality={bot.personality}
            roamStage={roamStage}
          />
        </span>
        <span className="robot-fx" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="robot-emote" data-open="0" aria-hidden="true" />
      </span>
      <span className="robot-motes" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="robot-sleep" aria-hidden="true">
        <b>z</b>
        <b>z</b>
        <b>Z</b>
      </span>
    </div>
  );
}
