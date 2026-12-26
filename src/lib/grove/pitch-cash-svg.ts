import {
  BAG_FILL,
  BAG_NECK,
  BAG_SHADOW,
  BAG_TAG,
  BAG_TIE_BELOW_NECK,
  BAG_TIE_CINCH,
  BAG_TIE_TAIL,
  BILL_BAND,
  BILL_EDGE,
  BILL_FACE,
  BILL_FACE_DARK,
  BILL_FACE_LIGHT,
  BILL_INK,
  BILL_PANEL,
  CASH_OUTLINE,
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
import { layoutCashCluster } from "./pitch-cash-layout.ts";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

export function pitchCashSvgMarkup(
  amount: number,
  status: PitchCashStatus,
  viewport: CashViewport = "desktop",
  seed = "pitch",
): string {
  const model = pitchCashModel(amount, viewport);
  if (model.kind === "empty") return emptyFoldSvg(model.layout.lineWeight);
  const cluster = layoutCashCluster({ amount, seed, viewport });
  const items = cluster.items
    .map((item) => {
      const body =
        item.kind === "pile"
          ? notePileSvg({
              index: item.index,
              width: model.layout.pileWidth,
              height: model.layout.pileHeight,
              overlap: 0,
              lineWeight: model.layout.lineWeight,
              oldest: item.oldest,
            })
          : cashBagSvg({
              tag: item.tagged ? (model.tagValue ?? "") : "",
              status,
              width: model.layout.bagWidth,
              height: model.layout.bagHeight,
              tier: model.bagTier ?? 1,
              visualTier: model.layout.visualTier ?? model.bagTier ?? 1,
              lineWeight: model.layout.lineWeight,
              tagAboveTie: model.layout.tagAboveTie,
              showTag: item.tagged,
            });
      return `<div class="pitch-cash-item" data-cash-item="${item.kind}" data-cash-foot="${item.footY.toFixed(2)}" style="position:absolute;left:${item.x}px;top:${item.y}px;width:${item.width}px;height:${item.height}px;z-index:${item.zIndex};transform:scale(${model.layout.scale});transform-origin:left top">${body}</div>`;
    })
    .join("");
  const pilesAttr = model.pileCount > 0 ? ` data-cash-piles=""` : "";
  return `<div class="pitch-cash-cluster" data-cash-cluster=""${pilesAttr} style="position:relative;width:${cluster.width}px;height:${cluster.height}px">${items}</div>`;
}

function emptyFoldSvg(lineWeight: number): string {
  const w = EMPTY_FOLD.width;
  const h = EMPTY_FOLD.height;
  return `<svg class="pitch-cash-empty" data-cash-empty="" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}">
    <ellipse cx="${w / 2}" cy="${h + 1.4}" rx="${w * 0.42}" ry="1.5" fill="#2a1c12" opacity="0.28"/>
    <g transform="rotate(${EMPTY_FOLD.rotate} ${w / 2} ${h / 2})">
      ${banknoteMarkup({
        x: 0.4,
        y: 0.6,
        width: w - 0.8,
        height: h - 0.4,
        lineWeight,
        detailed: true,
        face: BILL_FACE,
      })}
      <path d="M${w / 2} 1.1 V${h - 0.2}" stroke="${BILL_INK}" stroke-width="${0.7 * lineWeight}" opacity="0.55"/>
      <path d="M${w / 2 - 0.6} 1.4 Q${w / 2 + 1.4} ${h / 2} ${w / 2 - 0.4} ${h - 0.4}" fill="none" stroke="${BILL_FACE_LIGHT}" stroke-width="${0.6 * lineWeight}" opacity="0.7"/>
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
  const notes = Math.max(3, Math.min(5, pileNoteCount(input.index)));
  const billW = input.width * 0.9;
  const billH = Math.max(8.6, input.height * 0.68);
  const parts: string[] = [
    `<ellipse cx="${input.width / 2}" cy="${input.height - 0.8}" rx="${input.width * 0.4}" ry="${Math.max(1.4, input.height * 0.1)}" fill="#2a1c12" opacity="0.3"/>`,
  ];
  for (let note = 0; note < notes; note += 1) {
    const top = note === notes - 1;
    const lift = note * Math.max(1.15, (input.height - billH - 1.4) / Math.max(notes - 1, 1));
    const x = (input.width - billW) / 2 + (note % 2 === 0 ? -1.1 : 1.3) + (note === 0 ? -0.4 : 0);
    const y = Math.max(0.2, input.height - billH - 1.1 - lift);
    const rot = pileScatterDeg(input.index, note);
    const face = note % 2 === 0 ? BILL_FACE : BILL_FACE_DARK;
    parts.push(`<g transform="rotate(${rot} ${input.width / 2} ${input.height - 2})">
      ${banknoteMarkup({
        x,
        y,
        width: billW,
        height: billH,
        lineWeight: input.lineWeight,
        detailed: top,
        face: top ? BILL_FACE_LIGHT : face,
      })}
    </g>`);
  }
  if (input.index % 2 === 1) {
    const bandX = input.width * 0.42;
    parts.push(`<g data-cash-band="">
      <rect x="${bandX}" y="${input.height * 0.28}" width="${Math.max(3.2, input.width * 0.12)}" height="${input.height * 0.62}" rx="0.4" fill="${BILL_BAND}" stroke="${BILL_INK}" stroke-width="${0.45 * input.lineWeight}" opacity="0.92"/>
      <path d="M${bandX + 0.6} ${input.height * 0.4} H${bandX + Math.max(2.4, input.width * 0.1)}" stroke="${BILL_INK}" stroke-width="${0.35 * input.lineWeight}" opacity="0.45"/>
    </g>`);
  }
  return `<svg class="pitch-cash-pile" data-cash-pile="${input.index}" width="${input.width}" height="${input.height}" viewBox="0 0 ${input.width} ${input.height}" style="margin-left:${input.overlap ? -input.overlap : 0}px;filter:${input.oldest ? `brightness(${oldestPileShade()})` : "none"}">${parts.join("")}</svg>`;
}

function banknoteMarkup(input: {
  x: number;
  y: number;
  width: number;
  height: number;
  lineWeight: number;
  detailed: boolean;
  face: string;
}): string {
  const { x, y, width: w, height: h, lineWeight } = input;
  const inset = Math.max(0.7, Math.min(1.3, h * 0.12));
  const panelX = x + inset + 0.7;
  const panelY = y + inset + 0.55;
  const panelW = Math.max(2, w - (inset + 0.7) * 2);
  const panelH = Math.max(2, h - (inset + 0.55) * 2);
  const ovalRx = Math.max(1.6, w * 0.11);
  const ovalRy = Math.max(1.8, h * 0.28);
  const mark = Math.max(1.5, Math.min(2.4, h * 0.22));
  const details = input.detailed
    ? `
      <rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="0.4" fill="${BILL_PANEL}" opacity="0.72"/>
      <rect x="${x + inset}" y="${y + inset}" width="${w - inset * 2}" height="${h - inset * 2}" rx="0.35" fill="none" stroke="${BILL_INK}" stroke-width="${0.35 * lineWeight}" opacity="0.7"/>
      <path d="M${x + inset + 0.5} ${y + h * 0.28} H${x + w - inset - 0.5}" stroke="${BILL_INK}" stroke-width="${0.22 * lineWeight}" opacity="0.35"/>
      <path d="M${x + inset + 0.5} ${y + h * 0.72} H${x + w - inset - 0.5}" stroke="${BILL_INK}" stroke-width="${0.22 * lineWeight}" opacity="0.35"/>
      <ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${ovalRx}" ry="${ovalRy}" fill="${BILL_FACE}" stroke="${BILL_INK}" stroke-width="${0.4 * lineWeight}" opacity="0.9"/>
      <ellipse cx="${x + w / 2}" cy="${y + h / 2 - ovalRy * 0.12}" rx="${ovalRx * 0.42}" ry="${ovalRy * 0.38}" fill="${BILL_PANEL}" opacity="0.55"/>
      ${cornerMark(x + inset + 0.35, y + inset + 0.25, mark, lineWeight)}
      ${cornerMark(x + w - inset - mark - 0.35, y + inset + 0.25, mark, lineWeight)}
      ${cornerMark(x + inset + 0.35, y + h - inset - mark - 0.15, mark, lineWeight)}
      ${cornerMark(x + w - inset - mark - 0.35, y + h - inset - mark - 0.15, mark, lineWeight)}
    `
    : `<rect x="${x + 1.1}" y="${y + 1}" width="${w - 2.2}" height="${h - 2}" rx="0.3" fill="none" stroke="${BILL_INK}" stroke-width="${0.3 * lineWeight}" opacity="0.45"/>`;
  return `<g data-cash-bill="">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.7" fill="${BILL_EDGE}"/>
    <rect x="${x + 0.4}" y="${y + 0.35}" width="${w - 0.8}" height="${h - 0.7}" rx="0.5" fill="${input.face}" stroke="${BILL_INK}" stroke-width="${0.55 * lineWeight}"/>
    ${details}
  </g>`;
}

function cornerMark(x: number, y: number, size: number, lineWeight: number): string {
  return `<g opacity="0.8">
    <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="0.2" fill="none" stroke="${BILL_INK}" stroke-width="${0.28 * lineWeight}"/>
    <path d="M${x + size * 0.28} ${y + size * 0.72} V${y + size * 0.28} H${x + size * 0.72}" fill="none" stroke="${BILL_INK}" stroke-width="${0.28 * lineWeight}"/>
  </g>`;
}

function bagNeckBillsSvg(neckX: number, neckTop: number, neck: number, lineWeight: number): string {
  const billW = neck + 5;
  const billH = 6.2;
  const left = neckX - 2.4;
  return `<g data-bag-bills="">
    <g transform="rotate(-8 ${neckX + neck / 2} ${neckTop + 2})">
      ${banknoteMarkup({ x: left, y: neckTop - 5.6, width: billW, height: billH + 1.4, lineWeight, detailed: false, face: BILL_FACE_DARK })}
    </g>
    <g transform="rotate(7 ${neckX + neck / 2} ${neckTop + 2})">
      ${banknoteMarkup({ x: left + 1.1, y: neckTop - 6.8, width: billW - 0.6, height: billH + 1.4, lineWeight, detailed: true, face: BILL_FACE_LIGHT })}
    </g>
  </g>`;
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
  showTag?: boolean;
}): string {
  const neck = BAG_NECK;
  const showTag = input.showTag !== false;
  const tagSide = !showTag || input.tagAboveTie ? 0 : BAG_TAG.width + BAG_TAG.thread + 6;
  const padTop = showTag && input.tagAboveTie ? BAG_TAG.height + BAG_TAG.thread + 6 : 4;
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
    ${bagNeckBillsSvg(neckX, neckTop, neck, input.lineWeight)}
    <path d="${path}" fill="${BAG_FILL}" stroke="${CASH_OUTLINE}" stroke-width="${2 * input.lineWeight}"/>
    <path d="M${left + 1.5} ${shadowY} H${right - 1.5} V${bodyBottom - 1.2} H${left + 1.5} Z" fill="${BAG_SHADOW}" opacity="0.55"/>
    ${seam ? `<path d="M${bellyX + input.width / 2} ${bellyTop + 3} V${bodyBottom - 5}" stroke="${CASH_OUTLINE}" stroke-width="${input.lineWeight}" opacity="${strained ? 0.95 : 0.5}"/>` : ""}
    ${strained ? `<path d="M${neckX + 2} ${neckTop + 3} h${neck - 4}" stroke="${CASH_OUTLINE}" stroke-width="${input.lineWeight}"/>` : ""}
    <rect x="${neckX - 1}" y="${cinchY}" width="${neck + 2}" height="${BAG_TIE_CINCH}" rx="1" fill="${band}" data-tie-band="${input.status}"/>
    ${tieTailsSvg(neckX + neck / 2, cinchY + BAG_TIE_CINCH, tie, band, input.lineWeight)}
    ${
      showTag
        ? `<line x1="${threadX1}" y1="${threadY1}" x2="${threadX2}" y2="${threadY2}" stroke="${TAG_OUTLINE}" stroke-width="${input.lineWeight}"/>
    <g data-cash-tag="">
      <rect x="${tagX}" y="${tagY}" width="${BAG_TAG.width}" height="${BAG_TAG.height}" rx="1.5" fill="${TAG_FILL}" stroke="${TAG_OUTLINE}" stroke-width="1" vector-effect="non-scaling-stroke"/>
      <text x="${tagX + BAG_TAG.width / 2}" y="${tagY + 10}" text-anchor="middle" fill="${CASH_OUTLINE}" font-size="${BAG_TAG.font}" font-family="Outfit, sans-serif">${esc(input.tag)}</text>
    </g>`
        : ""
    }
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
