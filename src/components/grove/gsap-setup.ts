import { useGSAP } from "@gsap/react";
import gsap from "gsap";

let registered = false;

export function ensureGsapClient() {
  if (typeof window === "undefined") return null;
  if (!registered) {
    gsap.registerPlugin(useGSAP);
    registered = true;
  }
  return gsap;
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export { gsap, useGSAP };
