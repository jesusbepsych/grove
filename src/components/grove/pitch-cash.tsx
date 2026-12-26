import { useEffect, useRef } from "react";
import {
  BAG_FILL,
  BAG_NECK,
  BAG_SHADOW,
  BAG_TAG,
  BAG_TIE_BELOW_NECK,
  BAG_TIE_CINCH,
  BAG_TIE_TAIL,
  CASH_FILL,
  CASH_OUTLINE,
  CASH_TOP_EDGE,
  EMPTY_FOLD,
  TAG_FILL,
  TAG_OUTLINE,
  TIE_BAND,
  bagBaseRadius,
  oldestPileShade,
  pileNoteCount,
  pileScatterDeg,
  pitchCashModel,
  tieConditionForStatus,
  type CashViewport,
  type PitchCashStatus,
} from "@/lib/grove/pitch-cash";
import { ensureGsapClient, prefersReducedMotion } from "./gsap-setup";

export function PitchCash({
  amount,
  status,
  viewport,
}: {
  amount: number;
  status: PitchCashStatus;
  viewport: CashViewport;
}) {
  const model = pitchCashModel(amount, viewport);
  const rootRef = useRef<HTMLDivElement>(null);
  const prev = useRef(model);

  useEffect(() => {
    const node = rootRef.current;
    const previous = prev.current;
    prev.current = model;
    const gsap = ensureGsapClient();
    if (!node || !gsap || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      if (previous.kind === "piles" && model.kind === "piles" && model.pileCount > previous.pileCount) {
        const newest = node.querySelector("[data-cash-pile]:last-of-type");
        if (newest) {
          gsap.fromTo(newest, { y: -6 }, { y: 0, duration: 0.14, ease: "power1.out" });
        }
      }
      if (previous.kind !== "bag" && model.kind === "bag") {
        const piles = node.querySelector("[data-cash-piles]");
        const bag = node.querySelector("[data-cash-bag]");
        const timeline = gsap.timeline();
        if (piles) timeline.to(piles, { scale: 0.2, opacity: 0, duration: 0.16, ease: "power1.in" });
        if (bag) timeline.fromTo(bag, { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.2, ease: "power1.out" });
      }
      if (previous.kind === "bag" && model.kind === "bag") {
        const bag = node.querySelector("[data-cash-bag]");
        if (!bag) return;
        if (previous.bagTier !== model.bagTier) {
          gsap.fromTo(bag, { scaleX: previous.layout.bagWidth / Math.max(model.layout.bagWidth, 1) }, { scaleX: 1, duration: 0.22, ease: "power1.out" });
        } else if (previous.amount !== model.amount) {
          gsap.fromTo(bag, { scaleY: 0.96 }, { scaleY: 1, duration: 0.18, ease: "power1.out" });
        }
      }
    }, node);
    return () => ctx.revert();
  }, [model]);

  const scale = model.layout.scale;
  return (
    <div className="pitch-cash-lift" aria-hidden="true">
    <div
      ref={rootRef}
      className="pitch-cash"
      data-pitch-cash=""
      data-cash-kind={model.kind}
      data-cash-amount={model.amount}
      data-pile-count={model.pileCount}
      data-bag-tier={model.bagTier ?? ""}
      data-visual-tier={model.layout.visualTier ?? ""}
      data-bag-width={model.layout.bagWidth || ""}
      data-tie={tieConditionForStatus(status)}
      data-cash-status={status}
      style={{ transform: `scale(${scale})`, transformOrigin: "left bottom" }}
    >
      {model.kind === "empty" ? <EmptyFold lineWeight={model.layout.lineWeight} /> : null}
      {model.kind === "piles" ? (
        <div
          className="pitch-cash-piles"
          data-cash-piles=""
          style={{
            gap: model.layout.pileOverlap ? 0 : model.layout.pileGap,
          }}
        >
          {Array.from({ length: model.pileCount }, (_, index) => (
            <NotePile
              key={index}
              index={index}
              width={model.layout.pileWidth}
              height={model.layout.pileHeight}
              overlap={index > 0 ? model.layout.pileOverlap : 0}
              lineWeight={model.layout.lineWeight}
              oldest={index === 0}
            />
          ))}
        </div>
      ) : null}
      {model.kind === "bag" && model.bagTier ? (
        <CashBag
          tag={model.tagValue ?? ""}
          status={status}
          width={model.layout.bagWidth}
          height={model.layout.bagHeight}
          tier={model.bagTier}
          visualTier={model.layout.visualTier ?? model.bagTier}
          lineWeight={model.layout.lineWeight}
          tagAboveTie={model.layout.tagAboveTie}
        />
      ) : null}
    </div>
    </div>
  );
}

function EmptyFold({ lineWeight }: { lineWeight: number }) {
  return (
    <svg
      className="pitch-cash-empty"
      data-cash-empty=""
      width={EMPTY_FOLD.width}
      height={EMPTY_FOLD.height + 4}
      viewBox={`0 0 ${EMPTY_FOLD.width} ${EMPTY_FOLD.height + 4}`}
    >
      <g transform={`rotate(${EMPTY_FOLD.rotate} ${EMPTY_FOLD.width / 2} ${EMPTY_FOLD.height / 2})`}>
        <rect x="0.5" y="1" width={EMPTY_FOLD.width - 1} height={EMPTY_FOLD.height - 1} rx="1" fill={CASH_FILL} stroke={CASH_OUTLINE} strokeWidth={lineWeight} />
        <path d={`M4 3.5 H${EMPTY_FOLD.width - 5}`} stroke={CASH_TOP_EDGE} strokeWidth={1.2 * lineWeight} />
        <path d={`M${EMPTY_FOLD.width / 2} 1.5 V${EMPTY_FOLD.height - 0.5}`} stroke={CASH_OUTLINE} strokeWidth={0.8 * lineWeight} opacity="0.7" />
      </g>
    </svg>
  );
}

function NotePile({
  index,
  width,
  height,
  overlap,
  lineWeight,
  oldest,
}: {
  index: number;
  width: number;
  height: number;
  overlap: number;
  lineWeight: number;
  oldest: boolean;
}) {
  const notes = pileNoteCount(index);
  return (
    <svg
      className="pitch-cash-pile"
      data-cash-pile={index}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{
        marginLeft: overlap ? -overlap : 0,
        filter: oldest ? `brightness(${oldestPileShade()})` : undefined,
      }}
    >
      {Array.from({ length: notes }, (_, note) => {
        const top = note === notes - 1;
        const y = height - 7 - note * 2.6;
        return (
          <g key={note} transform={`rotate(${pileScatterDeg(index, note)} ${width / 2} ${height / 2})`}>
            <rect
              x="1.5"
              y={y}
              width={width - 3}
              height="7"
              rx="0.8"
              fill={CASH_FILL}
              stroke={top ? CASH_OUTLINE : "none"}
              strokeWidth={top ? 2 * lineWeight : 0}
            />
            {top ? <path d={`M4 ${y + 1.4} H${width - 5}`} stroke={CASH_TOP_EDGE} strokeWidth={1.4 * lineWeight} /> : null}
          </g>
        );
      })}
    </svg>
  );
}

function CashBag({
  tag,
  status,
  width,
  height,
  tier,
  visualTier,
  lineWeight,
  tagAboveTie,
}: {
  tag: string;
  status: PitchCashStatus;
  width: number;
  height: number;
  tier: 1 | 2 | 3 | 4 | 5;
  visualTier: 1 | 2 | 3 | 4 | 5;
  lineWeight: number;
  tagAboveTie: boolean;
}) {
  const neck = BAG_NECK;
  const tagSide = tagAboveTie ? 0 : BAG_TAG.width + BAG_TAG.thread + 4;
  const padTop = tagAboveTie ? BAG_TAG.height + BAG_TAG.thread + 4 : 6;
  const svgW = width + tagSide + 8;
  const svgH = height + padTop + 4;
  const bellyX = tagAboveTie ? 4 : tagSide + 2;
  const neckTop = padTop;
  const neckX = bellyX + (width - neck) / 2;
  const bodyTop = neckTop + 12;
  const bodyBottom = neckTop + height;
  const radius = bagBaseRadius(visualTier);
  const splay = tier === 5 ? 2 : 0;
  const band = TIE_BAND[status];
  const tie = tieConditionForStatus(status);
  const strained = tier === 5;
  const seam = tier >= 3;
  const cinchY = neckTop + BAG_TIE_BELOW_NECK;
  const tagX = tagAboveTie ? neckX + neck / 2 - BAG_TAG.width / 2 : 2;
  const tagY = tagAboveTie ? 1 : cinchY + 8;
  const threadX1 = neckX + (tagAboveTie ? neck / 2 : 0);
  const threadY1 = cinchY + 1;
  const threadX2 = tagAboveTie ? tagX + BAG_TAG.width / 2 : tagX + BAG_TAG.width;
  const threadY2 = tagAboveTie ? tagY + BAG_TAG.height : tagY;

  return (
    <svg
      className="pitch-cash-bag"
      data-cash-bag=""
      data-bag-tier={tier}
      data-bag-width={width}
      data-bag-height={height}
      data-tie={tie}
      width={svgW}
      height={svgH}
      viewBox={`0 0 ${svgW} ${svgH}`}
    >
      <path
        d={`M${neckX} ${neckTop}
            h${neck}
            v10
            L${bellyX + width + splay} ${bodyTop + 6}
            L${bellyX + width + splay} ${bodyBottom - radius}
            Q${bellyX + width + splay} ${bodyBottom} ${bellyX + width + splay - radius} ${bodyBottom}
            L${bellyX - splay + radius} ${bodyBottom}
            Q${bellyX - splay} ${bodyBottom} ${bellyX - splay} ${bodyBottom - radius}
            L${bellyX - splay} ${bodyTop + 6}
            L${neckX} ${neckTop + 10}
            Z`}
        fill={BAG_FILL}
        stroke={CASH_OUTLINE}
        strokeWidth={2 * lineWeight}
      />
      <path
        d={`M${bellyX - splay + 1} ${bodyTop + (bodyBottom - bodyTop) * 0.66}
            h${width + splay * 2 - 2}
            v${(bodyBottom - bodyTop) * 0.34 - 1}
            h${-(width + splay * 2 - 2)}
            z`}
        fill={BAG_SHADOW}
        opacity="0.7"
      />
      {seam ? (
        <path
          d={`M${bellyX + width / 2} ${bodyTop + 4} v${bodyBottom - bodyTop - 8}`}
          stroke={CASH_OUTLINE}
          strokeWidth={lineWeight}
          opacity={strained ? 0.95 : 0.5}
        />
      ) : null}
      {strained ? <path d={`M${neckX + 2} ${neckTop + 3} h${neck - 4}`} stroke={CASH_OUTLINE} strokeWidth={lineWeight} /> : null}
      <rect x={neckX - 1} y={cinchY} width={neck + 2} height={BAG_TIE_CINCH} rx="1" fill={band} data-tie-band={status} />
      <TieTails x={neckX + neck / 2} y={cinchY + BAG_TIE_CINCH} condition={tie} color={band} lineWeight={lineWeight} />
      <line x1={threadX1} y1={threadY1} x2={threadX2} y2={threadY2} stroke={TAG_OUTLINE} strokeWidth={lineWeight} />
      <g data-cash-tag="">
        <rect
          x={tagX}
          y={tagY}
          width={BAG_TAG.width}
          height={BAG_TAG.height}
          rx="1.5"
          fill={TAG_FILL}
          stroke={TAG_OUTLINE}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        <text
          x={tagX + BAG_TAG.width / 2}
          y={tagY + 10}
          textAnchor="middle"
          fill={CASH_OUTLINE}
          fontSize={BAG_TAG.font}
          fontFamily="Outfit, sans-serif"
        >
          {tag}
        </text>
      </g>
    </svg>
  );
}

function TieTails({
  x,
  y,
  condition,
  color,
  lineWeight,
}: {
  x: number;
  y: number;
  condition: ReturnType<typeof tieConditionForStatus>;
  color: string;
  lineWeight: number;
}) {
  if (condition === "tight") {
    return (
      <g data-tie-condition="tight">
        <circle cx={x} cy={y - 1} r="2.2" fill={color} stroke={CASH_OUTLINE} strokeWidth={0.6 * lineWeight} />
        <path d={`M${x - 1.5} ${y} v${BAG_TIE_TAIL}`} stroke={color} strokeWidth={1.4 * lineWeight} />
        <path d={`M${x + 1.5} ${y} v${BAG_TIE_TAIL}`} stroke={color} strokeWidth={1.4 * lineWeight} />
      </g>
    );
  }
  if (condition === "frayed") {
    return (
      <g data-tie-condition="frayed">
        <path d={`M${x - 2} ${y} v${BAG_TIE_TAIL}`} stroke={color} strokeWidth={1.1 * lineWeight} />
        <path d={`M${x} ${y} l-1.2 ${BAG_TIE_TAIL}`} stroke={color} strokeWidth={0.8 * lineWeight} />
        <path d={`M${x + 2} ${y} v${BAG_TIE_TAIL - 1}`} stroke={color} strokeWidth={1.1 * lineWeight} />
        <path d={`M${x + 2.4} ${y + 2} l1.4 2`} stroke={color} strokeWidth={0.7 * lineWeight} />
      </g>
    );
  }
  if (condition === "loose") {
    return (
      <g data-tie-condition="loose">
        <path d={`M${x - 3} ${y - 1} q-1 4 1 ${BAG_TIE_TAIL + 1}`} stroke={color} strokeWidth={1.2 * lineWeight} fill="none" />
        <path d={`M${x + 3} ${y} q2 3 0 ${BAG_TIE_TAIL + 2}`} stroke={color} strokeWidth={1.2 * lineWeight} fill="none" />
      </g>
    );
  }
  return (
    <g data-tie-condition="plain">
      <path d={`M${x - 1.5} ${y} v${BAG_TIE_TAIL}`} stroke={color} strokeWidth={1.3 * lineWeight} />
      <path d={`M${x + 1.5} ${y} v${BAG_TIE_TAIL}`} stroke={color} strokeWidth={1.3 * lineWeight} />
    </g>
  );
}
