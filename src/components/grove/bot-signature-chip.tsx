import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import {
  botSignatureColor,
  botSignatureRingPx,
  resolveBotCharacter,
  type BotCharacterQuery,
} from "@/lib/grove/bot-characters";

export function BotSignatureChip({
  bot,
  size,
  className,
  children,
  ...rest
}: {
  bot: BotCharacterQuery;
  size: number;
  className?: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLSpanElement>, "color">) {
  const character = resolveBotCharacter(bot);
  return (
    <span
      className={cn("bot-signature-chip inline-flex shrink-0 items-center justify-center", className)}
      data-bot-signature={character.id}
      {...rest}
      style={
        {
          width: size,
          height: size,
          ["--bot-signature"]: botSignatureColor(bot),
          ["--bot-signature-ring"]: `${botSignatureRingPx(size)}px`,
        } as CSSProperties
      }
    >
      {children}
    </span>
  );
}
