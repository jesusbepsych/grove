import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { CourierPose, MailPersona } from "@/lib/grove/mail";
import {
  alignedMailWalkDrawRect,
  mailSpriteFrameIndex,
  mailSpriteFrameSourceRect,
  mailWalkClipFor,
  mailWalkSheetFlip,
  mailWalkSheetSrc,
  shouldPlayMailWalkSheet,
} from "@/lib/grove/mail-spritesheets";

const CAST: Record<
  MailPersona,
  { skin: string; hair: string; cloth: string; clothDeep: string; accent: string; paper: string }
> = {
  everyday: {
    skin: "#f0c7a4",
    hair: "#3b2a22",
    cloth: "#5f9e8f",
    clothDeep: "#0e7c72",
    accent: "#d7efe9",
    paper: "#fff8ee",
  },
  scholar: {
    skin: "#e8b892",
    hair: "#1f2a33",
    cloth: "#3d6d7a",
    clothDeep: "#234854",
    accent: "#c5e4ea",
    paper: "#f4fbfc",
  },
  studio: {
    skin: "#efc2a0",
    hair: "#4a2c22",
    cloth: "#c56a3a",
    clothDeep: "#8d4320",
    accent: "#f6e7d4",
    paper: "#fff6ee",
  },
};

export function MailCourier({
  persona,
  pose,
  unreadCount,
  className,
  label,
  facing = 1,
  walking = false,
  reducedMotion = false,
  indoor = false,
}: {
  persona: MailPersona;
  pose: CourierPose;
  unreadCount: number;
  className?: string;
  label: string;
  facing?: 1 | -1;
  walking?: boolean;
  reducedMotion?: boolean;
  indoor?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const ink = CAST[persona];
  const wrapRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const phaseRef = useRef(0);
  const clip = mailWalkClipFor(persona);
  const walkSrc = mailWalkSheetSrc(persona);
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const playWalk = shouldPlayMailWalkSheet({
    persona,
    walking,
    sheetLoaded,
    reducedMotion,
    indoor,
    pose,
  });

  useEffect(() => {
    if (!walkSrc) return;
    let cancelled = false;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (cancelled) return;
      imageRef.current = image;
      setSheetLoaded(true);
    };
    image.onerror = () => {
      if (cancelled) return;
      imageRef.current = null;
      setSheetLoaded(false);
    };
    image.src = walkSrc;
    return () => {
      cancelled = true;
    };
  }, [walkSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !clip) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = (elapsedSec: number) => {
      const cssW = Math.max(1, wrap.clientWidth);
      const cssH = Math.max(1, wrap.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      const image = imageRef.current;
      if (!playWalk || !image) {
        canvas.dataset.walkFrame = "";
        return;
      }
      const frame = mailSpriteFrameIndex(elapsedSec, clip.fps, clip.frames);
      const source = mailSpriteFrameSourceRect(clip, frame);
      const dest = alignedMailWalkDrawRect({ cssW, cssH, persona, clip });
      const flip = mailWalkSheetFlip(facing, clip.naturalFacing);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.save();
      if (flip < 0) {
        ctx.translate(cssW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(image, source.sx, source.sy, source.sw, source.sh, dest.dx, dest.dy, dest.dw, dest.dh);
      ctx.restore();
      canvas.dataset.walkFrame = String(frame);
    };

    if (!playWalk) {
      phaseRef.current = 0;
      draw(0);
      return;
    }

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      phaseRef.current += Math.max(0, (now - last) / 1000);
      last = now;
      draw(phaseRef.current);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [clip, facing, persona, playWalk]);

  return (
    <span
      ref={wrapRef}
      className={cn("mail-courier-figure", className)}
      data-walk-sheet={playWalk ? "playing" : sheetLoaded ? "ready" : walkSrc ? "loading" : "none"}
      data-sprite-locomotion={playWalk ? "walk" : "svg"}
    >
      <svg
        viewBox="0 0 160 188"
        className="mail-courier"
        data-persona={persona}
        data-pose={pose}
        data-facing={facing === 1 ? "right" : "left"}
        data-walking={walking ? "true" : "false"}
        data-walk-sheet={playWalk ? "playing" : "svg"}
        role="img"
        aria-hidden={label ? undefined : true}
        aria-label={label || undefined}
      >
        <defs>
          <linearGradient id={`${uid}-cloth`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={ink.cloth} />
            <stop offset="1" stopColor={ink.clothDeep} />
          </linearGradient>
        </defs>
        <ellipse className="mail-shadow" cx="80" cy="176" rx="38" ry="6" fill="rgba(26,43,40,0.12)" />
        <g transform={facing === -1 ? "translate(160 0) scale(-1 1)" : undefined}>
          <g className="mail-actor">
            {pose === "sleep" ? <SleepingFigure persona={persona} ink={ink} uid={uid} /> : <StandingFigure persona={persona} pose={pose} ink={ink} uid={uid} unreadCount={unreadCount} />}
          </g>
        </g>
        {pose === "sleep" ? (
          <g className="mail-zzz" fill="#5c6d69" fontFamily="Fraunces, Georgia, serif" fontSize="13">
            <text x="112" y="58">z</text>
            <text className="mail-zzz-b" x="124" y="46">z</text>
            <text className="mail-zzz-c" x="136" y="34">Z</text>
          </g>
        ) : null}
      </svg>
      {clip ? <canvas ref={canvasRef} className="mail-courier-walk" aria-hidden="true" /> : null}
    </span>
  );
}

function StandingFigure({
  persona,
  pose,
  ink,
  uid,
  unreadCount,
}: {
  persona: MailPersona;
  pose: CourierPose;
  ink: (typeof CAST)[MailPersona];
  uid: string;
  unreadCount: number;
}) {
  const stack =
    pose === "busy"
      ? Math.min(4, Math.max(2, unreadCount - 1))
      : pose === "idle" || pose === "selected" || pose === "wave" || pose === "hop"
        ? 1
        : 0;
  return (
    <g>
      {persona === "scholar" ? <Backpack ink={ink} /> : null}
      <Legs ink={ink} />
      <g className="mail-torso">
        <Body persona={persona} ink={ink} uid={uid} />
        <g className="mail-arm-l">
          <Arm ink={ink} side="left" />
        </g>
        <g className="mail-arm-r">
          <Arm ink={ink} side="right" />
          {persona === "everyday" ? <CoffeeMug /> : null}
          {persona === "studio" ? <Clipboard ink={ink} /> : null}
        </g>
        <g className="mail-prop">
          {persona === "everyday" ? <Satchel ink={ink} /> : null}
          {persona === "scholar" ? <Notebook ink={ink} /> : null}
          {persona === "studio" ? <Tote ink={ink} /> : null}
          <EnvelopeStack count={stack} heldOut={pose === "selected"} />
        </g>
      </g>
      <g className="mail-head">
        <Head persona={persona} ink={ink} />
      </g>
    </g>
  );
}

function SleepingFigure({
  persona,
  ink,
  uid,
}: {
  persona: MailPersona;
  ink: (typeof CAST)[MailPersona];
  uid: string;
}) {
  return (
    <g className="mail-sleep" transform="translate(6 36) rotate(-12 80 120)">
      <ellipse cx="86" cy="132" rx="48" ry="20" fill={`url(#${uid}-cloth)`} />
      <ellipse cx="46" cy="118" rx="20" ry="18" fill={ink.skin} />
      <path d="M28 116c4-16 18-22 30-16 6 4 8 12 4 18-10 4-24 4-34-2z" fill={ink.hair} />
      <path d="M38 120c4 2 8 2 11 0" stroke="#1a2b28" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M40 128c5 3 10 3 14 0" stroke="#1a2b28" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      {persona === "scholar" ? (
        <g fill="none" stroke="#1a2b28" strokeWidth="1.3">
          <circle cx="40" cy="118" r="4.2" />
          <circle cx="52" cy="118" r="4.2" />
        </g>
      ) : null}
      <ellipse cx="118" cy="140" rx="14" ry="8" fill={ink.skin} />
      {persona === "everyday" ? <ellipse cx="124" cy="148" rx="16" ry="9" fill="#c4a574" /> : null}
      {persona === "studio" ? <rect x="108" y="142" width="24" height="16" rx="3" fill={ink.accent} stroke={ink.clothDeep} /> : null}
    </g>
  );
}

function Legs({ ink }: { ink: (typeof CAST)[MailPersona] }) {
  return (
    <g className="mail-legs">
      <rect className="mail-leg-l" x="62" y="132" width="12" height="34" rx="6" fill={ink.clothDeep} />
      <rect className="mail-leg-r" x="86" y="132" width="12" height="34" rx="6" fill={ink.clothDeep} />
      <ellipse cx="68" cy="168" rx="10" ry="5" fill="#3b2a22" />
      <ellipse cx="92" cy="168" rx="10" ry="5" fill="#3b2a22" />
    </g>
  );
}

function Body({
  persona,
  ink,
  uid,
}: {
  persona: MailPersona;
  ink: (typeof CAST)[MailPersona];
  uid: string;
}) {
  if (persona === "everyday") {
    return (
      <g>
        <path d="M48 78c4-16 18-24 32-24s28 8 32 24l6 52H42z" fill={`url(#${uid}-cloth)`} />
        <path d="M70 62c4 10 16 10 20 0" fill="none" stroke={ink.accent} strokeWidth="3" />
        <rect x="74" y="96" width="12" height="18" rx="3" fill={ink.clothDeep} opacity="0.35" />
      </g>
    );
  }
  if (persona === "scholar") {
    return (
      <g>
        <path d="M50 80c3-14 16-22 30-22s27 8 30 22l4 50H46z" fill={`url(#${uid}-cloth)`} />
        <path d="M58 86h44" stroke={ink.accent} strokeWidth="2" />
      </g>
    );
  }
  return (
    <g>
      <path d="M50 80c4-14 16-22 30-22s26 8 30 22l5 50H45z" fill="#f3d2b8" />
      <path d="M52 92h56l-3 38H55z" fill={`url(#${uid}-cloth)`} />
      <path d="M80 92v38" stroke={ink.accent} strokeWidth="2" />
    </g>
  );
}

function Arm({ ink, side }: { ink: (typeof CAST)[MailPersona]; side: "left" | "right" }) {
  const x = side === "left" ? 40 : 108;
  return (
    <g>
      <rect x={x} y="86" width="14" height="40" rx="7" fill={ink.cloth} />
      <circle cx={x + 7} cy="128" r="7" fill={ink.skin} />
    </g>
  );
}

function Head({ persona, ink }: { persona: MailPersona; ink: (typeof CAST)[MailPersona] }) {
  return (
    <g>
      <circle cx="80" cy="52" r="22" fill={ink.skin} />
      {persona === "everyday" ? (
        <path d="M58 50c2-18 14-26 22-26 12 0 22 8 24 24-8-8-16-10-24-10s-16 4-22 12z" fill={ink.hair} />
      ) : persona === "scholar" ? (
        <path d="M58 48c1-16 12-24 22-24s21 8 22 24c-6-10-14-12-22-12s-16 3-22 12z" fill={ink.hair} />
      ) : (
        <path d="M57 54c0-20 12-30 23-30 13 0 24 10 24 28-4-10-10-16-22-16-10 0-18 6-25 18z" fill={ink.hair} />
      )}
      <circle cx="72" cy="54" r="2.1" fill="#1a2b28" />
      <circle cx="88" cy="54" r="2.1" fill="#1a2b28" />
      <path d="M74 63c4 3 8 3 12 0" fill="none" stroke="#1a2b28" strokeWidth="1.5" strokeLinecap="round" />
      {persona === "scholar" ? (
        <g fill="none" stroke="#1a2b28" strokeWidth="1.5">
          <circle cx="72" cy="54" r="6" />
          <circle cx="88" cy="54" r="6" />
          <path d="M78 54h4" />
        </g>
      ) : null}
    </g>
  );
}

function Satchel({ ink }: { ink: (typeof CAST)[MailPersona] }) {
  return (
    <g className="mail-satchel">
      <path d="M96 92c18 4 28 18 26 34" fill="none" stroke="#8a6232" strokeWidth="3" />
      <rect x="98" y="112" width="34" height="26" rx="5" fill="#c4a574" stroke="#8a6232" />
      <rect x="108" y="118" width="14" height="4" rx="2" fill={ink.clothDeep} />
    </g>
  );
}

function CoffeeMug() {
  return (
    <g className="mail-mug">
      <rect x="118" y="118" width="14" height="16" rx="3" fill="#fff8ee" stroke="#8a6232" />
      <path d="M132 122h5c3 0 3 8 0 8h-5" fill="none" stroke="#8a6232" />
      <path d="M122 114c1-4 3-4 4 0" fill="none" stroke="#c56a3a" strokeWidth="1.2" />
    </g>
  );
}

function Backpack({ ink }: { ink: (typeof CAST)[MailPersona] }) {
  return (
    <g>
      <rect x="54" y="78" width="52" height="36" rx="10" fill={ink.clothDeep} />
      <rect x="70" y="86" width="20" height="10" rx="3" fill={ink.accent} />
    </g>
  );
}

function Notebook({ ink }: { ink: (typeof CAST)[MailPersona] }) {
  return (
    <g className="mail-notebook">
      <rect x="100" y="108" width="26" height="32" rx="2" fill={ink.paper} stroke={ink.clothDeep} />
      <path d="M106 116h14M106 122h14M106 128h10" stroke={ink.cloth} strokeWidth="1.2" />
    </g>
  );
}

function Tote({ ink }: { ink: (typeof CAST)[MailPersona] }) {
  return (
    <g className="mail-tote">
      <path d="M42 108h28l-3 28H45z" fill={ink.accent} stroke={ink.clothDeep} />
      <path d="M48 108c2-10 14-10 16 0" fill="none" stroke={ink.clothDeep} />
    </g>
  );
}

function Clipboard({ ink }: { ink: (typeof CAST)[MailPersona] }) {
  return (
    <g className="mail-clipboard">
      <rect x="116" y="104" width="22" height="30" rx="2" fill="#fff8ee" stroke={ink.clothDeep} />
      <rect x="122" y="100" width="10" height="6" rx="1" fill={ink.cloth} />
      <path d="M120 114h14M120 120h14M120 126h10" stroke={ink.clothDeep} strokeWidth="1.1" />
    </g>
  );
}

function EnvelopeStack({ count, heldOut }: { count: number; heldOut: boolean }) {
  if (count <= 0) return null;
  return (
    <g className="mail-envelopes" transform={heldOut ? "translate(18 8)" : "translate(0 0)"}>
      {Array.from({ length: count }, (_, index) => (
        <g key={index} transform={`translate(${58 + index * 2} ${118 - index * 5})`}>
          <rect width="28" height="18" rx="2" fill="#fff8ee" stroke="#c56a3a" />
          <path d="M0 0l14 10 14-10" fill="none" stroke="#c56a3a" />
        </g>
      ))}
    </g>
  );
}
