import { Link } from "@tanstack/react-router";
import { Store } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import {
  changeTone,
  formatChange,
  formatUsd,
  homePinnedCoins,
  updatedAgoLabel,
} from "@/lib/grove/crypto";
import { useCryptoMarket } from "@/lib/grove/use-crypto-market";
import { CryptoCredit } from "./crypto-credit";
import { CryptoSparkline } from "./crypto-sparkline";
import { ensureGsapClient, prefersReducedMotion, useGSAP } from "./gsap-setup";

export function CryptoHomeCard() {
  const market = useCryptoMarket();
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pinned = useMemo(() => homePinnedCoins(market.coins), [market.coins]);
  const quotes = useMemo(() => {
    const byId = new Map(market.quotes.map((quote) => [quote.id, quote]));
    return pinned.map((coin) => ({ coin, quote: byId.get(coin.coinId) }));
  }, [market.quotes, pinned]);

  useGSAP(
    () => {
      const gsap = ensureGsapClient();
      if (!gsap || !rootRef.current) return;
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        rootRef.current.querySelectorAll("[data-home-coin]"),
        { y: 8 },
        { y: 0, duration: 0.4, stagger: 0.05, ease: "power2.out" },
      );
    },
    { scope: rootRef, dependencies: [pinned.map((coin) => coin.coinId).join(",")] },
  );

  useEffect(() => {
    const gsap = ensureGsapClient();
    if (!gsap || !rootRef.current || prefersReducedMotion()) return;
    const boards = rootRef.current.querySelectorAll<HTMLElement>("[data-home-coin]");
    const ctx = gsap.context(() => {
      boards.forEach((board, index) => {
        gsap.to(board, {
          y: index % 2 === 0 ? -2 : 2,
          duration: 2.4 + index * 0.15,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        });
      });
    }, rootRef);
    return () => ctx.revert();
  }, [pinned.length]);

  if (market.status === "pages") return null;

  return (
    <motion.div ref={rootRef} whileHover={reduceMotion ? undefined : { y: -1 }}>
      <div className="crypto-home-card rounded-3xl p-3 shadow-card sm:p-4" data-crypto-home="">
      <Link
        to="/marketplace"
        className="block"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-mute">Village market</p>
            <h2 className="font-display text-2xl leading-none">Today's stall</h2>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-paper/80 px-3 py-1 text-xs text-teal-deep">
            <Store className="size-3.5" aria-hidden="true" />
            Marketplace
          </span>
        </div>
        {market.status === "error" && !quotes.length ? (
          <p className="mt-2 text-sm text-clay">{market.error}</p>
        ) : null}
        {pinned.length === 0 ? (
          <p className="mt-2 text-sm text-mute">Pin three to five coins from the marketplace and they will hang here.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {quotes.map(({ coin, quote }) => {
              const tone = changeTone(quote?.change24h);
              return (
                <li
                  key={coin.coinId}
                  className="crypto-home-board rounded-2xl px-2.5 py-2"
                  data-home-coin={coin.coinId}
                  data-tone={tone}
                >
                  <div className="flex items-center gap-2">
                    {coin.iconUrl ? <img src={coin.iconUrl} alt="" className="size-5 rounded-full bg-paper" /> : null}
                    <p className="truncate text-sm font-medium">{coin.symbol}</p>
                    <span className={`ml-auto text-[11px] ${tone === "up" ? "text-teal-deep" : tone === "down" ? "text-clay" : "text-mute"}`}>
                      {formatChange(quote?.change24h)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-end justify-between gap-2">
                    <p className="font-display text-lg leading-none tabular-nums">{formatUsd(quote?.price ?? null)}</p>
                    <CryptoSparkline values={quote?.sparkline ?? []} tone={tone} width={56} height={18} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-2 text-[11px] text-mute" data-crypto-updated="">
          {market.stale ? "Showing last prices · " : ""}
          {updatedAgoLabel(market.updatedAt)}
        </div>
      </Link>
      <div className="mt-1 flex justify-end">
        <CryptoCredit />
      </div>
      </div>
    </motion.div>
  );
}
