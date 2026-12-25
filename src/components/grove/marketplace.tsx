import { Pin, PinOff, Plus, Search, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  HOME_PIN_LIMIT,
  canPinHome,
  changeTone,
  formatChange,
  formatUsd,
  homePinnedCoins,
  updatedAgoLabel,
  type CoinChartRange,
  type CoinQuote,
  type CoinSearchHit,
  type WatchlistCoin,
} from "@/lib/grove/crypto";
import { loadCoinChart, loadTrending, searchCrypto, useCryptoMarket } from "@/lib/grove/use-crypto-market";
import { CryptoCredit } from "./crypto-credit";
import { CryptoSparkline } from "./crypto-sparkline";
import { ensureGsapClient, prefersReducedMotion, useGSAP } from "./gsap-setup";
import { Button, useEscape } from "./ui";

export function Marketplace({ initialCoinId = null }: { initialCoinId?: string | null }) {
  const market = useCryptoMarket();
  const reduceMotion = useReducedMotion();
  const stallRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CoinSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [specials, setSpecials] = useState<CoinQuote[]>([]);
  const [specialsStale, setSpecialsStale] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialCoinId);
  const [busyId, setBusyId] = useState("");
  const prevPrices = useRef<Record<string, number>>({});

  useEffect(() => {
    if (initialCoinId) setOpenId(initialCoinId);
  }, [initialCoinId]);

  const quotesById = useMemo(() => new Map(market.quotes.map((quote) => [quote.id, quote])), [market.quotes]);
  const watched = useMemo(() => new Set(market.coins.map((coin) => coin.coinId)), [market.coins]);
  const pinnedCount = homePinnedCoins(market.coins).length;

  useGSAP(
    () => {
      const gsap = ensureGsapClient();
      if (!gsap || !stallRef.current || prefersReducedMotion()) return;
      gsap.fromTo(
        stallRef.current.querySelectorAll("[data-stall-piece]"),
        { y: 16 },
        { y: 0, duration: 0.55, stagger: 0.08, ease: "power3.out" },
      );
    },
    { scope: stallRef },
  );

  useEffect(() => {
    if (market.staticSite) return;
    let cancelled = false;
    void loadTrending()
      .then((payload) => {
        if (cancelled) return;
        setSpecials(payload.quotes);
        setSpecialsStale(payload.stale);
      })
      .catch(() => {
        if (!cancelled) setSpecials([]);
      });
    return () => {
      cancelled = true;
    };
  }, [market.staticSite]);

  useEffect(() => {
    if (market.staticSite) return;
    const needle = query.trim();
    if (needle.length < 1) {
      setHits([]);
      setSearchError("");
      return;
    }
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchCrypto(needle)
        .then((result) => {
          setHits(result.hits);
          setSearchError("");
        })
        .catch((error: unknown) => {
          setSearchError(error instanceof Error ? error.message : "Could not search coins.");
        })
        .finally(() => setSearching(false));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query, market.staticSite]);

  useEffect(() => {
    const gsap = ensureGsapClient();
    if (!gsap || prefersReducedMotion()) {
      for (const quote of market.quotes) {
        if (quote.price != null) prevPrices.current[quote.id] = quote.price;
      }
      return;
    }
    const ctx = gsap.context(() => {
      for (const quote of market.quotes) {
        if (quote.price == null) continue;
        const previous = prevPrices.current[quote.id];
        prevPrices.current[quote.id] = quote.price;
        if (previous == null || previous === quote.price) continue;
        const board = stallRef.current?.querySelector(`[data-price-board="${quote.id}"]`);
        if (!board) continue;
        const up = quote.price > previous;
        gsap.fromTo(
          board,
          { rotateX: up ? -12 : 12, y: up ? -6 : 6 },
          { rotateX: 0, y: 0, duration: 0.55, ease: "back.out(1.6)" },
        );
      }
    }, stallRef);
    return () => ctx.revert();
  }, [market.quotes]);

  async function addCoin(hit: { id: string; symbol: string; name: string; iconUrl: string }) {
    setBusyId(hit.id);
    try {
      await market.mutate({ action: "add", coin: hit });
      const gsap = ensureGsapClient();
      const board = stallRef.current?.querySelector(`[data-price-board="${hit.id}"]`);
      if (gsap && board && !prefersReducedMotion()) {
        gsap.fromTo(board, { scale: 0.86, opacity: 0.4 }, { scale: 1, opacity: 1, duration: 0.45, ease: "back.out(1.8)" });
      }
    } finally {
      setBusyId("");
    }
  }

  async function removeCoin(coinId: string) {
    setBusyId(coinId);
    try {
      await market.mutate({ action: "remove", coinId });
      if (openId === coinId) setOpenId(null);
    } finally {
      setBusyId("");
    }
  }

  async function togglePin(coin: WatchlistCoin) {
    setBusyId(coin.coinId);
    try {
      await market.mutate({ action: "pin", coinId: coin.coinId, pinned: !coin.pinnedHome });
    } finally {
      setBusyId("");
    }
  }

  const openCoin = market.coins.find((coin) => coin.coinId === openId) ?? null;
  const openQuote = openId ? quotesById.get(openId) ?? specials.find((quote) => quote.id === openId) ?? null : null;

  if (market.status === "pages") {
    return (
      <div className="crypto-stall rounded-[2rem] p-6 shadow-card" data-marketplace="pages">
        <p className="text-xs uppercase tracking-[0.18em] text-mute">Village market</p>
        <h1 className="font-display text-4xl">Marketplace</h1>
        <p className="mt-2 max-w-lg text-sm text-mute">This published copy waits for the live Grove app to hang live prices.</p>
        <div className="mt-4">
          <CryptoCredit />
        </div>
      </div>
    );
  }

  return (
    <div ref={stallRef} className="crypto-stall overflow-hidden rounded-[2rem] shadow-card" data-marketplace="true">
      <div className="crypto-awning" data-stall-piece="" aria-hidden="true" />
      <div className="relative px-4 pb-5 pt-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3" data-stall-piece="">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#fff4df]">Village market</p>
            <h1 className="font-display text-4xl text-[#fff8ee]">Marketplace</h1>
            <p className="mt-1 max-w-xl text-sm text-[#fff4df]">
              Search any coin, hang it on the watchlist, and pin three to five boards for Home.
            </p>
          </div>
          <p className="text-xs text-[#f6e7d4]" data-crypto-updated="">
            {market.stale || specialsStale ? "Showing last prices · " : ""}
            {updatedAgoLabel(market.updatedAt)}
          </p>
        </div>

        <label className="crypto-chalkboard mt-5 block" data-stall-piece="">
          <span className="sr-only">Search coins</span>
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-[#d7efe9]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search any coin, like sol"
            className="h-12 w-full rounded-2xl bg-transparent py-2 pr-3 pl-10 text-sm text-[#f6e7d4] outline-none placeholder:text-[#d7efe9]/70"
            data-crypto-search=""
          />
        </label>
        {searching ? <p className="mt-2 text-xs text-[#f6e7d4]/80">Checking the ledger…</p> : null}
        {searchError ? <p className="mt-2 text-xs text-[#f6c7a8]">{searchError}</p> : null}
        {hits.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2" data-crypto-hits="">
            {hits.map((hit) => (
              <li key={hit.id} className="flex items-center gap-3 rounded-2xl bg-[#fff8ee]/95 px-3 py-2 text-ink">
                {hit.iconUrl ? <img src={hit.iconUrl} alt="" className="size-8 rounded-full" /> : <span className="size-8 rounded-full bg-sand" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{hit.name}</p>
                  <p className="text-xs text-mute">
                    {hit.symbol}
                    {hit.marketCapRank ? ` · #${hit.marketCapRank}` : ""}
                  </p>
                </div>
                {watched.has(hit.id) ? (
                  <span className="text-xs text-teal-deep">On the stall</span>
                ) : (
                  <Button
                    variant="quiet"
                    className="h-9 px-3"
                    disabled={busyId === hit.id}
                    onClick={() => void addCoin(hit)}
                    data-crypto-add={hit.id}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Add
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        <section className="mt-6" data-stall-piece="">
          <h2 className="font-display text-2xl text-[#fff8ee]">Today's specials</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {specials.map((quote) => (
              <li key={quote.id}>
                <SpecialCrate
                  quote={quote}
                  watched={watched.has(quote.id)}
                  busy={busyId === quote.id}
                  onAdd={() =>
                    void addCoin({ id: quote.id, symbol: quote.symbol, name: quote.name, iconUrl: quote.image })
                  }
                  onOpen={() => setOpenId(quote.id)}
                />
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-6" data-stall-piece="">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-display text-2xl text-[#fff8ee]">Watchlist boards</h2>
            <p className="text-xs text-[#f6e7d4]/80">
              Home pins {pinnedCount}/{HOME_PIN_LIMIT}
            </p>
          </div>
          {market.status === "error" && !market.coins.length ? <p className="mt-3 text-sm text-[#f6c7a8]">{market.error}</p> : null}
          {market.status === "loading" ? <div className="mt-3 h-28 rounded-3xl bg-[#fff8ee]/20" /> : null}
          {market.coins.length === 0 && market.status === "ready" ? (
            <p className="mt-3 text-sm text-[#f6e7d4]/80">The stall is empty. Search a coin or pick a special.</p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {market.coins.map((coin) => (
                <li key={coin.coinId}>
                  <PriceBoard
                    coin={coin}
                    quote={quotesById.get(coin.coinId)}
                    canPin={canPinHome(market.coins, coin.coinId)}
                    busy={busyId === coin.coinId}
                    onOpen={() => setOpenId(coin.coinId)}
                    onPin={() => void togglePin(coin)}
                    onRemove={() => void removeCoin(coin.coinId)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-5">
          <CryptoCredit className="text-[#f6e7d4]" />
        </div>
      </div>

      <AnimatePresence>
        {openId ? (
          <CoinArrival
            coinId={openId}
            coin={openCoin}
            quote={openQuote}
            reduceMotion={Boolean(reduceMotion)}
            watched={watched.has(openId)}
            onClose={() => setOpenId(null)}
            onAdd={
              openQuote
                ? () =>
                    void addCoin({
                      id: openQuote.id,
                      symbol: openQuote.symbol,
                      name: openQuote.name,
                      iconUrl: openQuote.image,
                    })
                : undefined
            }
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function SpecialCrate({
  quote,
  watched,
  busy,
  onAdd,
  onOpen,
}: {
  quote: CoinQuote;
  watched: boolean;
  busy: boolean;
  onAdd: () => void;
  onOpen: () => void;
}) {
  const tone = changeTone(quote.change24h);
  return (
    <div className="crypto-crate rounded-2xl p-3">
      <button type="button" className="flex w-full items-center gap-2 text-left" onClick={onOpen}>
        {quote.image ? <img src={quote.image} alt="" className="size-8 rounded-full bg-paper" /> : null}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{quote.name}</p>
          <p className="text-xs text-mute">{quote.symbol}</p>
        </div>
      </button>
      <p className="mt-2 font-display text-xl tabular-nums">{formatUsd(quote.price)}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className={tone === "up" ? "text-teal-deep" : tone === "down" ? "text-clay" : "text-mute"}>{formatChange(quote.change24h)}</span>
        <CryptoSparkline values={quote.sparkline} tone={tone} />
      </div>
      {watched ? (
        <p className="mt-2 text-xs text-teal-deep">Already hanging</p>
      ) : (
        <Button variant="quiet" className="mt-2 h-9 w-full" disabled={busy} onClick={onAdd} data-crypto-add={quote.id}>
          Hang on stall
        </Button>
      )}
    </div>
  );
}

function PriceBoard({
  coin,
  quote,
  canPin,
  busy,
  onOpen,
  onPin,
  onRemove,
}: {
  coin: WatchlistCoin;
  quote?: CoinQuote;
  canPin: boolean;
  busy: boolean;
  onOpen: () => void;
  onPin: () => void;
  onRemove: () => void;
}) {
  const tone = changeTone(quote?.change24h);
  return (
    <article className="crypto-board rounded-2xl p-3" data-price-board={coin.coinId} data-tone={tone}>
      <div className="crypto-board-hook" aria-hidden="true" />
      <button type="button" className="flex w-full items-center gap-2 text-left" onClick={onOpen} data-crypto-open={coin.coinId}>
        {coin.iconUrl ? <img src={coin.iconUrl} alt="" className="size-8 rounded-full bg-paper" /> : null}
        <div className="min-w-0">
          <p className="truncate font-medium">{coin.name}</p>
          <p className="text-xs text-mute">{coin.symbol}</p>
        </div>
      </button>
      <p className="mt-2 font-display text-2xl tabular-nums">{formatUsd(quote?.price ?? null)}</p>
      <div className="mt-1 flex items-center justify-between gap-2 text-sm">
        <span className={tone === "up" ? "text-teal-deep" : tone === "down" ? "text-clay" : "text-mute"}>{formatChange(quote?.change24h)}</span>
        <CryptoSparkline values={quote?.sparkline ?? []} tone={tone} />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1 rounded-full bg-paper px-3 text-xs text-teal-deep"
          onClick={onPin}
          disabled={busy || (!coin.pinnedHome && !canPin)}
          data-crypto-pin={coin.coinId}
        >
          {coin.pinnedHome ? <Pin className="size-3.5" aria-hidden="true" /> : <PinOff className="size-3.5" aria-hidden="true" />}
          {coin.pinnedHome ? "On Home" : "Pin to Home"}
        </button>
        <button
          type="button"
          className="ml-auto inline-flex size-9 items-center justify-center rounded-full text-clay hover:bg-sand"
          onClick={onRemove}
          disabled={busy}
          aria-label={`Remove ${coin.name}`}
          data-crypto-remove={coin.coinId}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function CoinArrival({
  coinId,
  coin,
  quote,
  reduceMotion,
  watched,
  onClose,
  onAdd,
}: {
  coinId: string;
  coin: WatchlistCoin | null;
  quote: CoinQuote | null;
  reduceMotion: boolean;
  watched: boolean;
  onClose: () => void;
  onAdd?: () => void;
}) {
  const [range, setRange] = useState<CoinChartRange>("1");
  const [points, setPoints] = useState<number[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  useEscape(true, onClose);

  useEffect(() => {
    let cancelled = false;
    void loadCoinChart(coinId, range)
      .then((chart) => {
        if (!cancelled) setPoints(chart.points.map((point) => point.price));
      })
      .catch(() => {
        if (!cancelled) setPoints(quote?.sparkline ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [coinId, range, quote?.sparkline]);

  useGSAP(
    () => {
      const gsap = ensureGsapClient();
      if (!gsap || !panelRef.current || reduceMotion || prefersReducedMotion()) return;
      gsap.fromTo(panelRef.current, { y: 24, scale: 0.97 }, { y: 0, scale: 1, duration: 0.45, ease: "power3.out" });
    },
    { dependencies: [coinId] },
  );

  const name = coin?.name ?? quote?.name ?? coinId;
  const symbol = coin?.symbol ?? quote?.symbol ?? "";
  const image = coin?.iconUrl || quote?.image || "";
  const tone = changeTone(quote?.change24h);

  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/35 p-3 sm:items-center"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="crypto-arrival w-full max-w-lg rounded-[1.75rem] p-5 shadow-card"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label={name}
        data-crypto-detail={coinId}
      >
        <div className="flex items-start gap-3">
          {image ? <img src={image} alt="" className="size-12 rounded-full bg-paper" /> : null}
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-[0.18em] text-mute">Stall board</p>
            <h2 className="font-display text-3xl">{name}</h2>
            <p className="text-sm text-mute">{symbol}</p>
          </div>
          <button type="button" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-mist" onClick={onClose} aria-label="Close">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-4 font-display text-4xl tabular-nums">{formatUsd(quote?.price ?? null)}</p>
        <p className={tone === "up" ? "text-teal-deep" : tone === "down" ? "text-clay" : "text-mute"}>{formatChange(quote?.change24h)} today</p>
        <div className="mt-3 flex gap-2">
          {(["1", "7", "30"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`h-9 rounded-full px-3 text-xs ${range === value ? "bg-teal text-paper" : "bg-paper text-mute"}`}
              onClick={() => setRange(value)}
            >
              {value === "1" ? "24h" : `${value}d`}
            </button>
          ))}
        </div>
        <div className="mt-4 rounded-2xl bg-paper/80 p-3">
          <div className="w-full overflow-hidden">
            <CryptoSparkline values={points} tone={tone} width={280} height={120} />
          </div>
        </div>
        {!watched && onAdd ? (
          <Button className="mt-4" onClick={onAdd}>
            Hang on stall
          </Button>
        ) : null}
        <div className="mt-4">
          <CryptoCredit />
        </div>
      </div>
    </motion.div>
  );
}
