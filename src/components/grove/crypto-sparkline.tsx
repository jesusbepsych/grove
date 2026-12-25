import { useEffect, useRef } from "react";
import { sparklinePath } from "@/lib/grove/crypto";
import { ensureGsapClient, prefersReducedMotion } from "./gsap-setup";

export function CryptoSparkline({
  values,
  tone,
  width = 72,
  height = 24,
  draw = true,
}: {
  values: number[];
  tone: "up" | "down" | "flat";
  width?: number;
  height?: number;
  draw?: boolean;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const d = sparklinePath(values, width, height);
  const stroke = tone === "up" ? "#0e7c72" : tone === "down" ? "#c56a3a" : "#5c6d69";

  useEffect(() => {
    const path = pathRef.current;
    const gsap = ensureGsapClient();
    if (!path || !gsap || !d) return;
    const length = path.getTotalLength();
    if (!draw || prefersReducedMotion()) {
      gsap.set(path, { strokeDasharray: "none", strokeDashoffset: 0 });
      return;
    }
    gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
    const tween = gsap.to(path, { strokeDashoffset: 0, duration: 0.7, ease: "power2.out" });
    return () => {
      tween.kill();
      gsap.set(path, { strokeDasharray: "none", strokeDashoffset: 0 });
    };
  }, [d, draw]);

  if (!d) return <span className="inline-block" style={{ width, height }} aria-hidden="true" />;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="max-w-full overflow-visible" aria-hidden="true">
      <path ref={pathRef} d={d} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
