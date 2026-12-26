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
  type TieCondition,
} from "./pitch-cash.ts";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

export function pitchCashSvgMarkup(
  amount: number,
  status: PitchCashStatus,
  viewport: CashViewport = "desktop",
): string {
  const model = pitchCashModel(amount, viewport);
  if (model.kind === "empty") return emptyFoldSvg(model.layout.lineWeight);
  if (model.kind === "piles") {
    const piles = Array.from({ length: model.pileCount }, (_, index) =>
      notePileSvg({
        index,
        width: model.layout.pileWidth,
        height: model.layout.pileHeight,
        overlap: index > 0 ? model.layout.pileOverlap : 0,
        lineWeight: model.layout.lineWeight,
        oldest: index === 0,
      }),
    ).join("");
    const gap = model.layout.pileOverlap ? 0 : model.layout.pileGap;
    return `<div class="pitch-cash-piles" data-cash-piles="" style="display:flex;align-items:flex-end;gap:${gap}px">${piles}</div>`;
  }
  return cashBagSvg({
    tag: model.tagValue ?? "",
    status,
    width: model.layout.bagWidth,
    height: model.layout.bagHeight,
    tier: model.bagTier ?? 1,
    visualTier: model.layout.visualTier ?? model.bagTier ?? 1,
    lineWeight: model.layout.lineWeight,
    tagAboveTie: model.layout.tagAboveTie,
  });
}

function emptyFoldSvg(lineWeight: number): string {
  const w = EMPTY_FOLD.width;
  const h = EMPTY_FOLD.height;
  return `<svg class="pitch-cash-empty" data-cash-empty="" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}">
    <g transform="rotate(${EMPTY_FOLD.rotate} ${w / 2} ${h / 2})">
      <rect x="0.5" y="1" width="${w - 1}" height="${h - 1}" rx="1" fill="${CASH_FILL}" stroke="${CASH_OUTLINE}" stroke-width="${lineWeight}"/>
      <path d="M4 3.5 H${w - 5}" stroke="${CASH_TOP_EDGE}" stroke-width="${1.2 * lineWeight}"/>
      <path d="M${w / 2} 1.5 V${h - 0.5}" stroke="${CASH_OUTLINE}" stroke-width="${0.8 * lineWeight}" opacity="0.7"/>
    </g>
  </svg>`;
}

function notePileSvg(input: {
  index: number;
  width: number;
  height: number;
  overlap: number;
  lineWeight: number;
  oldest: boolean;
}): string {
  const notes = Math.max(4, pileNoteCount(input.index));
  const noteH = Math.max(7.2, input.height * 0.5);
  const step = Math.max(2.1, (input.height - noteH - 1.2) / Math.max(notes - 1, 1));
  const parts: string[] = [];
  for (let note = 0; note < notes; note += 1) {
    const top = note === notes - 1;
    const y = Math.max(0.4, input.height - noteH - 0.4 - note * step);
    const x = 0.6 + (note % 2 === 0 ? 0 : 3.2);
    const rot = pileScatterDeg(input.index, note);
    parts.push(`<g transform="rotate(${rot} ${input.width / 2} ${input.height - 2})">
      <rect x="${x}" y="${y}" width="${input.width - 4.4}" height="${noteH}" rx="1.3" fill="${CASH_FILL}" stroke="${top ? CASH_OUTLINE : "none"}" stroke-width="${top ? 2 * input.lineWeight : 0}"/>
      ${top ? `<path d="M${x + 2.4} ${y + 1.7} H${x + input.width - 8}" stroke="${CASH_TOP_EDGE}" stroke-width="${1.7 * input.lineWeight}"/>` : ""}
    </g>`);
  }
  return `<svg class="pitch-cash-pile" data-cash-pile="${input.index}" width="${input.width}" height="${input.height}" viewBox="0 0 ${input.width} ${input.height}" style="margin-left:${input.overlap ? -input.overlap : 0}px;filter:${input.oldest ? `brightness(${oldestPileShade()})` : "none"}">${parts.join("")}</svg>`;
}

function cashBagSvg(input: {
  tag: string;
  status: PitchCashStatus;
  width: number;
  height: number;
  tier: 1 | 2 | 3 | 4 | 5;
  visualTier: 1 | 2 | 3 | 4 | 5;
  lineWeight: number;
  tagAboveTie: boolean;
}): string {
  const neck = BAG_NECK;
  const tagSide = input.tagAboveTie ? 0 : BAG_TAG.width + BAG_TAG.thread + 6;
  const padTop = input.tagAboveTie ? BAG_TAG.height + BAG_TAG.thread + 6 : 4;
  const svgW = input.width + tagSide + 10;
  const svgH = input.height + padTop + BAG_TIE_TAIL + 4;
  const bellyX = input.tagAboveTie ? 5 : tagSide + 3;
  const neckTop = padTop;
  const neckX = bellyX + (input.width - neck) / 2;
  const cinchY = neckTop + BAG_TIE_BELOW_NECK;
  const bodyBottom = neckTop + input.height;
  const radius = bagBaseRadius(input.visualTier);
  const splay = input.tier === 5 ? 2.4 : 0;
  const left = bellyX - splay;
  const right = bellyX + input.width + splay;
  const band = TIE_BAND[input.status];
  const tie = tieConditionForStatus(input.status);
  const strained = input.tier === 5;
  const seam = input.tier >= 3;
  const tagX = input.tagAboveTie ? neckX + neck / 2 - BAG_TAG.width / 2 : 2;
  const tagY = input.tagAboveTie ? 1 : cinchY + 7;
  const threadX1 = input.tagAboveTie ? neckX + neck / 2 : neckX;
  const threadY1 = cinchY + 1.5;
  const threadX2 = input.tagAboveTie ? tagX + BAG_TAG.width / 2 : tagX + BAG_TAG.width;
  const threadY2 = input.tagAboveTie ? tagY + BAG_TAG.height : tagY + 1;
  const bellyTop = cinchY + BAG_TIE_CINCH + 1;
  const path = [
    `M${neckX} ${neckTop}`,
    `h${neck}`,
    `v${BAG_TIE_BELOW_NECK}`,
    `C${neckX + neck + 1} ${bellyTop + 2} ${right} ${bellyTop + 6} ${right} ${bellyTop + 12}`,
    `L${right} ${bodyBottom - radius}`,
    `Q${right} ${bodyBottom} ${right - radius} ${bodyBottom}`,
    `L${left + radius} ${bodyBottom}`,
    `Q${left} ${bodyBottom} ${left} ${bodyBottom - radius}`,
    `L${left} ${bellyTop + 12}`,
    `C${left} ${bellyTop + 6} ${neckX - 1} ${bellyTop + 2} ${neckX} ${cinchY}`,
    "Z",
  ].join(" ");
  const shadowY = neckTop + input.height * (2 / 3);
  return `<svg class="pitch-cash-bag" data-cash-bag="" data-bag-tier="${input.tier}" data-bag-width="${input.width}" data-bag-height="${input.height}" data-tie="${tie}" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
    <path d="${path}" fill="${BAG_FILL}" stroke="${CASH_OUTLINE}" stroke-width="${2 * input.lineWeight}"/>
    <path d="M${left + 1.5} ${shadowY} H${right - 1.5} V${bodyBottom - 1.2} H${left + 1.5} Z" fill="${BAG_SHADOW}" opacity="0.55"/>
    ${seam ? `<path d="M${bellyX + input.width / 2} ${bellyTop + 3} V${bodyBottom - 5}" stroke="${CASH_OUTLINE}" stroke-width="${input.lineWeight}" opacity="${strained ? 0.95 : 0.5}"/>` : ""}
    ${strained ? `<path d="M${neckX + 2} ${neckTop + 3} h${neck - 4}" stroke="${CASH_OUTLINE}" stroke-width="${input.lineWeight}"/>` : ""}
    <rect x="${neckX - 1}" y="${cinchY}" width="${neck + 2}" height="${BAG_TIE_CINCH}" rx="1" fill="${band}" data-tie-band="${input.status}"/>
    ${tieTailsSvg(neckX + neck / 2, cinchY + BAG_TIE_CINCH, tie, band, input.lineWeight)}
    <line x1="${threadX1}" y1="${threadY1}" x2="${threadX2}" y2="${threadY2}" stroke="${TAG_OUTLINE}" stroke-width="${input.lineWeight}"/>
    <g data-cash-tag="">
      <rect x="${tagX}" y="${tagY}" width="${BAG_TAG.width}" height="${BAG_TAG.height}" rx="1.5" fill="${TAG_FILL}" stroke="${TAG_OUTLINE}" stroke-width="1" vector-effect="non-scaling-stroke"/>
      <text x="${tagX + BAG_TAG.width / 2}" y="${tagY + 10}" text-anchor="middle" fill="${CASH_OUTLINE}" font-size="${BAG_TAG.font}" font-family="Outfit, sans-serif">${esc(input.tag)}</text>
    </g>
  </svg>`;
}

function tieTailsSvg(x: number, y: number, condition: TieCondition, color: string, lineWeight: number): string {
  if (condition === "tight") {
    return `<g data-tie-condition="tight">
      <circle cx="${x}" cy="${y - 1}" r="2.2" fill="${color}" stroke="${CASH_OUTLINE}" stroke-width="${0.6 * lineWeight}"/>
      <path d="M${x - 1.5} ${y} v${BAG_TIE_TAIL}" stroke="${color}" stroke-width="${1.4 * lineWeight}"/>
      <path d="M${x + 1.5} ${y} v${BAG_TIE_TAIL}" stroke="${color}" stroke-width="${1.4 * lineWeight}"/>
    </g>`;
  }
  if (condition === "frayed") {
    return `<g data-tie-condition="frayed">
      <path d="M${x - 2} ${y} v${BAG_TIE_TAIL}" stroke="${color}" stroke-width="${1.1 * lineWeight}"/>
      <path d="M${x} ${y} l-1.2 ${BAG_TIE_TAIL}" stroke="${color}" stroke-width="${0.8 * lineWeight}"/>
      <path d="M${x + 2} ${y} v${BAG_TIE_TAIL - 1}" stroke="${color}" stroke-width="${1.1 * lineWeight}"/>
      <path d="M${x + 2.4} ${y + 2} l1.4 2" stroke="${color}" stroke-width="${0.7 * lineWeight}"/>
    </g>`;
  }
  if (condition === "loose") {
    return `<g data-tie-condition="loose">
      <path d="M${x - 3} ${y - 1} q-1 4 1 ${BAG_TIE_TAIL + 1}" stroke="${color}" stroke-width="${1.2 * lineWeight}" fill="none"/>
      <path d="M${x + 3} ${y} q2 3 0 ${BAG_TIE_TAIL + 2}" stroke="${color}" stroke-width="${1.2 * lineWeight}" fill="none"/>
    </g>`;
  }
  return `<g data-tie-condition="plain">
    <path d="M${x - 1.5} ${y} v${BAG_TIE_TAIL}" stroke="${color}" stroke-width="${1.3 * lineWeight}"/>
    <path d="M${x + 1.5} ${y} v${BAG_TIE_TAIL}" stroke="${color}" stroke-width="${1.3 * lineWeight}"/>
  </g>`;
}
