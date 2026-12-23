import type { ReactNode } from "react";
import type { MailPersona } from "@/lib/grove/mail";
import type { DoorState } from "@/lib/grove/mail-roam";

export function MailNeighborhood({
  doors,
  lit,
}: {
  doors?: Record<MailPersona, DoorState>;
  lit?: Partial<Record<MailPersona, boolean>>;
}) {
  return (
    <svg
      className="mail-neighborhood"
      viewBox="0 0 1000 560"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      data-mail-neighborhood="true"
    >
      <defs>
        <linearGradient id="mail-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7f1e6" />
          <stop offset="0.55" stopColor="#eef6f2" />
          <stop offset="1" stopColor="#e7efe4" />
        </linearGradient>
        <linearGradient id="mail-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d5e4d4" />
          <stop offset="1" stopColor="#c5d7c4" />
        </linearGradient>
        <linearGradient id="mail-road" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e8d3b4" />
          <stop offset="1" stopColor="#dfc6a4" />
        </linearGradient>
      </defs>

      <rect width="1000" height="560" fill="url(#mail-sky)" />
      <circle cx="860" cy="72" r="32" fill="#f6e7d4" opacity="0.7" />
      <ellipse cx="180" cy="150" rx="220" ry="50" fill="url(#mail-hill)" opacity="0.7" />
      <ellipse cx="620" cy="138" rx="280" ry="56" fill="#d7efe9" opacity="0.45" />
      <path d="M0 230c140-30 250-14 390 8 150 24 280-8 610-20v330H0z" fill="#dce8d4" />
      <path d="M0 300c180-16 320 14 500 8 190-8 310-24 500-8v260H0z" fill="#d3e0cc" />

      <Cottage
        persona="everyday"
        open={doors?.everyday.open ?? 0}
        lit={Boolean(lit?.everyday || doors?.everyday.occupantId)}
        body={{ x: 78, y: 148, w: 118, h: 74, fill: "#f6efe3", stroke: "#d7c4a8" }}
        roof="M68 156l69-44 69 44z"
        roofFill="#c98962"
        door={{ x: 124, y: 176, w: 26, h: 46, fill: "#0e7c72" }}
        windows={[
          { x: 92, y: 168, w: 22, h: 18, fill: "#d7efe9", stroke: "#b7cfc8" },
          { x: 160, y: 168, w: 22, h: 18, fill: "#d7efe9", stroke: "#b7cfc8" },
        ]}
        extras={
          <>
            <rect x="196" y="190" width="8" height="22" rx="1" fill="#8a6232" />
            <rect x="190" y="182" width="20" height="12" rx="2" fill="#c56a3a" />
          </>
        }
      />

      <Cottage
        persona="scholar"
        open={doors?.scholar.open ?? 0}
        lit={Boolean(lit?.scholar || doors?.scholar.occupantId)}
        body={{ x: 438, y: 128, w: 132, h: 82, fill: "#f4f7f4", stroke: "#c9d5cc" }}
        roof="M426 136l78-48 78 48z"
        roofFill="#6f8f86"
        door={{ x: 490, y: 162, w: 28, h: 48, fill: "#3d6d7a" }}
        windows={[
          { x: 454, y: 154, w: 24, h: 20, fill: "#c5e4ea", stroke: "#b7cfc8" },
          { x: 530, y: 154, w: 24, h: 20, fill: "#c5e4ea", stroke: "#b7cfc8" },
        ]}
        extras={
          <>
            <rect x="548" y="108" width="12" height="28" fill="#8d6a4a" />
            <rect x="572" y="182" width="8" height="22" rx="1" fill="#8a6232" />
            <rect x="566" y="174" width="20" height="12" rx="2" fill="#c56a3a" />
          </>
        }
      />

      <Cottage
        persona="studio"
        open={doors?.studio.open ?? 0}
        lit={Boolean(lit?.studio || doors?.studio.occupantId)}
        body={{ x: 792, y: 150, w: 124, h: 72, fill: "#fff6ee", stroke: "#e0cbb3" }}
        roof="M782 158l72-42 72 42z"
        roofFill="#c56a3a"
        door={{ x: 838, y: 176, w: 26, h: 46, fill: "#8d4320" }}
        windows={[
          { x: 808, y: 168, w: 22, h: 18, fill: "#f6e7d4", stroke: "#e0cbb3" },
          { x: 876, y: 168, w: 22, h: 18, fill: "#f6e7d4", stroke: "#e0cbb3" },
        ]}
        extras={
          <>
            <rect x="916" y="190" width="8" height="22" rx="1" fill="#8a6232" />
            <rect x="910" y="182" width="20" height="12" rx="2" fill="#0e7c72" />
          </>
        }
      />

      <g fill="#8eaa86" opacity="0.7">
        <ellipse cx="250" cy="198" rx="18" ry="26" />
        <rect x="246" y="214" width="8" height="20" fill="#8a6232" />
        <ellipse cx="360" cy="190" rx="16" ry="22" />
        <rect x="356" y="204" width="7" height="18" fill="#8a6232" />
        <ellipse cx="700" cy="194" rx="20" ry="28" />
        <rect x="696" y="212" width="8" height="22" fill="#8a6232" />
        <ellipse cx="960" cy="204" rx="14" ry="20" />
        <rect x="956" y="216" width="7" height="16" fill="#8a6232" />
      </g>

      <path
        data-mail-road="upper"
        d="M50 292c90-16 150 10 230 4 90-8 150-18 240-6 80 12 160 4 250-10 50-8 110-2 180 8"
        fill="none"
        stroke="#eadcc6"
        strokeWidth="18"
        strokeLinecap="round"
        opacity="0.95"
      />
      <path
        data-mail-road="main"
        d="M30 368c100-22 160-4 250 12 90 16 160-16 250-8 100 10 170 24 260 8 70-12 140-6 190 6"
        fill="none"
        stroke="url(#mail-road)"
        strokeWidth="30"
        strokeLinecap="round"
      />
      <path
        data-mail-road="lower"
        d="M40 468c110 16 190-8 280 4 100 14 180-16 280-6 90 10 180 20 300 2"
        fill="none"
        stroke="#e4d0b4"
        strokeWidth="20"
        strokeLinecap="round"
      />

      <g fill="#b7c9a8" opacity="0.75">
        <ellipse cx="150" cy="500" rx="40" ry="13" />
        <ellipse cx="500" cy="512" rx="52" ry="15" />
        <ellipse cx="830" cy="496" rx="42" ry="13" />
      </g>

      <g data-mail-rest="everyday">
        <ellipse cx="180" cy="498" rx="44" ry="14" fill="#cfe0c4" />
        <rect x="148" y="478" width="64" height="8" rx="3" fill="#c4a574" />
        <rect x="154" y="486" width="6" height="14" fill="#8a6232" />
        <rect x="200" y="486" width="6" height="14" fill="#8a6232" />
      </g>
      <g data-mail-rest="scholar">
        <ellipse cx="500" cy="512" rx="52" ry="16" fill="#cfe0c4" />
      </g>
      <g data-mail-rest="studio">
        <ellipse cx="820" cy="492" rx="46" ry="14" fill="#cfe0c4" />
        <rect x="792" y="472" width="58" height="8" rx="3" fill="#c4a574" />
        <rect x="798" y="480" width="6" height="14" fill="#8a6232" />
        <rect x="838" y="480" width="6" height="14" fill="#8a6232" />
      </g>
    </svg>
  );
}

function Cottage({
  persona,
  open,
  lit,
  body,
  roof,
  roofFill,
  door,
  windows,
  extras,
}: {
  persona: MailPersona;
  open: number;
  lit: boolean;
  body: { x: number; y: number; w: number; h: number; fill: string; stroke: string };
  roof: string;
  roofFill: string;
  door: { x: number; y: number; w: number; h: number; fill: string };
  windows: Array<{ x: number; y: number; w: number; h: number; fill: string; stroke: string }>;
  extras: ReactNode;
}) {
  const swing = Math.max(0, Math.min(1, open));
  return (
    <g data-mail-house={persona} data-mail-occupied={lit ? "true" : "false"} opacity="0.94">
      <rect x={body.x} y={body.y} width={body.w} height={body.h} rx="6" fill={body.fill} stroke={body.stroke} />
      <path d={roof} fill={roofFill} opacity={persona === "studio" ? 0.85 : 1} />
      {windows.map((window) => (
        <rect
          key={`${window.x}-${window.y}`}
          className="mail-cottage-window"
          data-lit={lit ? "true" : "false"}
          x={window.x}
          y={window.y}
          width={window.w}
          height={window.h}
          rx="2"
          fill={lit ? "#f6d48a" : window.fill}
          stroke={window.stroke}
        />
      ))}
      <rect
        className="mail-cottage-interior"
        x={door.x}
        y={door.y}
        width={door.w}
        height={door.h}
        rx="3"
        fill="#3b2a22"
        opacity={0.35 + swing * 0.5}
      />
      <polygon
        className="mail-cottage-door"
        data-mail-door={persona}
        data-open={swing > 0.08 ? "true" : "false"}
        points={doorPoints(door, swing)}
        fill={door.fill}
        opacity="0.9"
      />
      <circle
        cx={door.x + door.w * (1 - swing * 0.7) - 5}
        cy={door.y + door.h / 2}
        r="1.6"
        fill="#f6e7d4"
      />
      {extras}
      {lit ? <circle className="mail-cottage-glow" cx={door.x + door.w / 2} cy={door.y - 10} r="7" fill="#f6d48a" opacity="0.55" /> : null}
    </g>
  );
}

function doorPoints(door: { x: number; y: number; w: number; h: number }, swing: number): string {
  const width = door.w * (1 - swing * 0.7);
  const inset = swing * 7;
  return `${door.x},${door.y} ${door.x + width},${door.y + inset} ${door.x + width},${door.y + door.h - inset} ${door.x},${door.y + door.h}`;
}