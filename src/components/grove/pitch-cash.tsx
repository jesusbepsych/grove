import { useEffect, useRef } from "react";
import { pitchCashModel, tieConditionForStatus, type CashViewport, type PitchCashStatus } from "@/lib/grove/pitch-cash";
import { pitchCashSvgMarkup } from "@/lib/grove/pitch-cash-svg";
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
  const markup = pitchCashSvgMarkup(amount, status, viewport);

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
          gsap.fromTo(
            bag,
            { scaleX: previous.layout.bagWidth / Math.max(model.layout.bagWidth, 1) },
            { scaleX: 1, duration: 0.22, ease: "power1.out" },
          );
        } else if (previous.amount !== model.amount) {
          gsap.fromTo(bag, { scaleY: 0.96 }, { scaleY: 1, duration: 0.18, ease: "power1.out" });
        }
      }
    }, node);
    return () => ctx.revert();
  }, [markup, model]);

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
        data-cash-tag={model.tagValue ?? ""}
        style={{ transform: `scale(${model.layout.scale})`, transformOrigin: "left bottom" }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    </div>
  );
}
