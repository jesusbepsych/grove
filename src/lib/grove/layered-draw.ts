import { layeredWorld, type LayeredMotion } from "./layered-pose.ts";
import { layeredPartSrc, type LayeredPilotId } from "./layered-rig.ts";

export type LayeredImages = Record<string, HTMLImageElement>;

const cache = new Map<string, Promise<LayeredImages>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}

export function loadLayeredImages(id: LayeredPilotId, partIds: string[]): Promise<LayeredImages> {
  const key = `${id}:${partIds.join(",")}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const pending = Promise.all(
    partIds.map(async (partId) => {
      const image = await loadImage(layeredPartSrc(id, partId));
      return [partId, image] as const;
    }),
  ).then((entries) => Object.fromEntries(entries));
  cache.set(key, pending);
  return pending;
}

export function drawLayeredRig(
  ctx: CanvasRenderingContext2D,
  motion: LayeredMotion,
  images: LayeredImages,
  cssW: number,
  cssH: number,
  pad: number,
) {
  const rig = motion.rig;
  const world = layeredWorld(motion);
  const scale = Math.min((cssW * 0.92) / rig.assembledSize.width, (cssH * 0.96) / rig.assembledSize.height);
  const originX = pad + cssW / 2;
  const originY = pad + cssH - Math.max(2, cssH * 0.02);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.translate(Math.round(originX), Math.round(originY));
  const face = motion.facingBlend;
  ctx.scale(face === 0 ? 0.04 : face, motion.scaleY);
  ctx.scale(scale, scale);
  const ordered = [...rig.parts].sort((a, b) => a.zOrder - b.zOrder);
  for (const part of ordered) {
    const image = images[part.id];
    const joint = world[part.id];
    if (!image || !joint) continue;
    ctx.save();
    ctx.translate(joint.x, joint.y);
    ctx.rotate((joint.deg * Math.PI) / 180);
    const partScale = part.drawScale ?? 1;
    if (partScale !== 1) ctx.scale(partScale, partScale);
    ctx.drawImage(image, -part.pivot.x, -part.pivot.y, part.width, part.height);
    ctx.restore();
  }
  ctx.restore();
}
