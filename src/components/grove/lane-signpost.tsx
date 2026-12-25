import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { changeTone, homePinnedCoins, type CoinQuote, type WatchlistCoin } from "@/lib/grove/crypto";
import {
  BOARD_HEIGHT,
  BOARD_OFFSET,
  BOARD_TOP_INSET,
  COLLAPSE_MS,
  LIVE_THROTTLE_MS,
  LONG_PRESS_MS,
  UNDO_MS,
  boardAriaLabel,
  boardKey,
  boardPitch,
  boardRotation,
  boardWidthForScene,
  signpostLeftPercent,
  endLongPress,
  fireLongPress,
  formatBoardChange,
  formatBoardPrice,
  liveAnnouncement,
  moveLongPress,
  nextBoardFocusId,
  placeUnpinMenu,
  postHeight,
  sceneDensity,
  signpostBoards,
  startLongPress,
  type LongPressSession,
  type MenuBox,
  type SignpostBoard,
} from "@/lib/grove/lane-signpost";
import { useCryptoMarket } from "@/lib/grove/use-crypto-market";
import { ensureGsapClient, prefersReducedMotion, useGSAP } from "./gsap-setup";

type MenuState = {
  coin: WatchlistCoin;
  boardId: string;
};

type UndoState = {
  coin: WatchlistCoin;
  index: number;
};

type CollapseGhost = {
  coin: WatchlistCoin;
  quote: CoinQuote | undefined;
  index: number;
};

export function LaneSignpost() {
  const market = useCryptoMarket();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<LongPressSession | null>(null);
  const pressTimer = useRef(0);
  const suppressClick = useRef(false);
  const liveStamp = useRef<Record<string, string>>({});
  const lastLiveAt = useRef(0);
  const undoTimer = useRef(0);
  const prevQuotes = useRef<Record<string, string>>({});
  const [sceneWidth, setSceneWidth] = useState(0);
  const [hover, setHover] = useState(false);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [menuBox, setMenuBox] = useState<MenuBox | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [ghost, setGhost] = useState<CollapseGhost | null>(null);
  const [liveText, setLiveText] = useState("");
  const [inView, setInView] = useState(true);
  const [skipSettle, setSkipSettle] = useState(false);

  const density = sceneDensity(sceneWidth);
  const pinned = useMemo(() => homePinnedCoins(market.coins), [market.coins]);
  const displayCoins = useMemo(() => {
    if (!ghost) return market.coins;
    if (market.coins.some((coin) => coin.coinId === ghost.coin.coinId && coin.pinnedHome)) return market.coins;
    const next = market.coins.map((coin) =>
      coin.coinId === ghost.coin.coinId ? { ...coin, pinnedHome: true } : coin,
    );
    if (!next.some((coin) => coin.coinId === ghost.coin.coinId)) {
      next.splice(Math.min(ghost.index, next.length), 0, { ...ghost.coin, pinnedHome: true });
    }
    return next;
  }, [ghost, market.coins]);
  const boards = useMemo(
    () => signpostBoards(displayCoins, market.quotes, density),
    [density, displayCoins, market.quotes],
  );
  const stale = market.stale || market.status === "error";
  const boardWidth = boardWidthForScene(sceneWidth);
  const pitch = boardPitch(boardWidth);
  const height = postHeight(boards.length, boardWidth);
  const leftPercent = signpostLeftPercent(sceneWidth, boardWidth);

  const openMarketplace = useCallback(
    (coinId?: string) => {
      void navigate({
        to: "/marketplace",
        search: coinId ? { coin: coinId } : {},
      });
    },
    [navigate],
  );

  useLayoutEffect(() => {
    const scene = rootRef.current?.closest("[data-mail-stage]");
    if (!(scene instanceof HTMLElement)) return;
    const measure = () => setSceneWidth(scene.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.2,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useGSAP(
    () => {
      const gsap = ensureGsapClient();
      if (!gsap || !rootRef.current || prefersReducedMotion() || skipSettle) return;
      gsap.fromTo(
        rootRef.current.querySelectorAll("[data-signpost-board]"),
        { y: -7 },
        { y: 0, duration: 0.42, stagger: 0.05, ease: "power2.out" },
      );
    },
    { scope: rootRef, dependencies: [boards.map(boardKey).join(","), density, skipSettle] },
  );

  useEffect(() => {
    if (skipSettle) setSkipSettle(false);
  }, [skipSettle]);

  useEffect(() => {
    const gsap = ensureGsapClient();
    const next: Record<string, string> = {};
    for (const board of boards) {
      if (board.kind !== "coin" && board.kind !== "top") continue;
      const stamp = `${board.quote?.price ?? ""}:${board.quote?.change24h ?? ""}`;
      next[board.coin.coinId] = stamp;
      const prior = prevQuotes.current[board.coin.coinId];
      if (!prior || prior === stamp || !gsap || prefersReducedMotion()) continue;
      const node = rootRef.current?.querySelector(`[data-coin-id="${board.coin.coinId}"] .lane-board-face`);
      if (!(node instanceof HTMLElement)) continue;
      gsap.fromTo(node, { rotateX: -72 }, { rotateX: 0, duration: 0.38, ease: "power2.out" });
    }
    prevQuotes.current = next;
  }, [boards]);

  useEffect(() => {
    const snapshot = liveAnnouncement(boards, liveStamp.current);
    liveStamp.current = snapshot.next;
    if (!snapshot.text || !inView) return;
    const now = Date.now();
    if (now - lastLiveAt.current < LIVE_THROTTLE_MS) return;
    lastLiveAt.current = now;
    setLiveText(snapshot.text);
  }, [boards, inView]);

  useEffect(() => {
    return () => {
      window.clearTimeout(pressTimer.current);
      window.clearTimeout(undoTimer.current);
    };
  }, []);

  const closeMenu = useCallback(
    (restoreFocus: boolean) => {
      const origin = menu?.boardId;
      setMenu(null);
      setMenuBox(null);
      if (restoreFocus && origin) {
        rootRef.current?.querySelector<HTMLElement>(`[data-board-id="${origin}"]`)?.focus();
      }
    },
    [menu?.boardId],
  );

  useLayoutEffect(() => {
    if (!menu) return;
    const scene = rootRef.current?.closest("[data-mail-stage]");
    const board = rootRef.current?.querySelector(`[data-board-id="${menu.boardId}"]`);
    const menuNode = menuRef.current;
    if (!(scene instanceof HTMLElement) || !(board instanceof HTMLElement) || !menuNode) return;
    const place = () => {
      const sceneBox = scene.getBoundingClientRect();
      const boardBox = board.getBoundingClientRect();
      setMenuBox(
        placeUnpinMenu({
          board: { left: boardBox.left, top: boardBox.top, width: boardBox.width, height: boardBox.height },
          scene: { left: sceneBox.left, top: sceneBox.top, width: sceneBox.width, height: sceneBox.height },
          menu: { width: Math.min(180, menuNode.offsetWidth || 180), height: menuNode.offsetHeight || 72 },
        }),
      );
    };
    place();
    const onScroll = () => closeMenu(false);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [closeMenu, menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [closeMenu, menu]);

  useEffect(() => {
    if (!menu || !menuBox) return;
    menuRef.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus();
  }, [menu, menuBox]);

  const openMenu = useCallback((coin: WatchlistCoin, boardId: string) => {
    setMenu({ coin, boardId });
    setMenuBox(null);
    try {
      navigator.vibrate?.(12);
    } catch {
      // Haptics are optional.
    }
  }, []);

  const clearPress = () => {
    window.clearTimeout(pressTimer.current);
    pressTimer.current = 0;
  };

  const onBoardPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, board: SignpostBoard) => {
    if (board.kind !== "coin" && board.kind !== "top") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    suppressClick.current = false;
    pressRef.current = startLongPress(event.pointerId, event.clientX, event.clientY, performance.now());
    const coin = board.coin;
    const boardId = boardKey(board);
    clearPress();
    pressTimer.current = window.setTimeout(() => {
      const current = pressRef.current;
      if (!current) return;
      const fired = fireLongPress(current, performance.now());
      pressRef.current = fired;
      if (fired.fired) {
        suppressClick.current = true;
        openMenu(coin, boardId);
      }
    }, LONG_PRESS_MS);
  };

  const onBoardPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!pressRef.current) return;
    pressRef.current = moveLongPress(pressRef.current, event.clientX, event.clientY);
    if (pressRef.current.cancelled) clearPress();
  };

  const onBoardPointerUp = () => {
    const result = endLongPress(pressRef.current);
    pressRef.current = null;
    clearPress();
    if (result.suppressClick) suppressClick.current = true;
  };

  const activateBoard = (board: SignpostBoard) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (board.kind === "top" && density === "mobile" && pinned.length > 0) {
      setSheetOpen(true);
      return;
    }
    if (board.kind === "coin" || board.kind === "top") {
      openMarketplace(board.coin.coinId);
      return;
    }
    openMarketplace();
  };

  const unpinCoin = async (coin: WatchlistCoin, index: number) => {
    const ids = boards.filter((board) => board.kind === "coin" || board.kind === "top").map(boardKey);
    const nextFocus = nextBoardFocusId(ids, coin.coinId);
    const quote = market.quotes.find((item) => item.id === coin.coinId);
    closeMenu(false);
    setGhost({ coin, quote, index });
    try {
      await market.mutate({ action: "pin", coinId: coin.coinId, pinned: false });
    } catch {
      setGhost(null);
      return;
    }
    const reduce = prefersReducedMotion() || Boolean(reduceMotion);
    const node = rootRef.current?.querySelector(`[data-coin-id="${coin.coinId}"]`);
    const gsap = ensureGsapClient();
    if (!reduce && gsap && node instanceof HTMLElement) {
      await gsap.to(node, { height: 0, opacity: 0, duration: COLLAPSE_MS / 1000, ease: "power1.in" });
      const rest = rootRef.current?.querySelectorAll("[data-signpost-board]");
      rest?.forEach((board) => {
        if (board === node) return;
        gsap.fromTo(board, { y: pitch }, { y: 0, duration: COLLAPSE_MS / 1000, ease: "power1.out" });
      });
    }
    setGhost(null);
    window.clearTimeout(undoTimer.current);
    setUndo({ coin, index });
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    requestAnimationFrame(() => {
      if (nextFocus) rootRef.current?.querySelector<HTMLElement>(`[data-board-id="${nextFocus}"]`)?.focus();
      else rootRef.current?.focus();
    });
  };

  const restorePin = async () => {
    if (!undo) return;
    const coin = undo.coin;
    window.clearTimeout(undoTimer.current);
    setUndo(null);
    setSkipSettle(true);
    try {
      await market.mutate({ action: "pin", coinId: coin.coinId, pinned: true });
    } catch {
      setUndo({ coin, index: undo.index });
    }
  };

  const onBoardKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, board: SignpostBoard) => {
    if (board.kind !== "coin" && board.kind !== "top") return;
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      openMenu(board.coin, boardKey(board));
    }
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? [])];
    const index = items.findIndex((item) => item === document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const scene = typeof document === "undefined" ? null : rootRef.current?.closest("[data-mail-stage]");

  return (
    <nav
      ref={rootRef}
      className={`lane-signpost${hover ? " is-hover" : ""}`}
      role="navigation"
      aria-label="Pinned markets"
      tabIndex={-1}
      data-lane-signpost="true"
      data-density={density}
      data-stale={stale ? "true" : "false"}
      style={{ height, left: `${leftPercent}%` }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div className="lane-signpost-shadow" aria-hidden="true" />
      <div className="lane-signpost-post" data-signpost-post="true" aria-hidden="true">
        <span className="lane-signpost-grain" />
        <span className="lane-signpost-weather" />
        <span className="lane-signpost-nail is-top" />
      </div>
      <div className="lane-signpost-boards">
        {boards.map((board, index) => (
          <SignpostBoardButton
            key={boardKey(board)}
            board={board}
            index={index}
            pitch={pitch}
            width={boardWidth}
            stale={stale}
            exiting={ghost?.coin.coinId === (board.kind === "coin" || board.kind === "top" ? board.coin.coinId : "")}
            expanded={menu?.boardId === boardKey(board)}
            onActivate={() => activateBoard(board)}
            onPointerDown={(event) => onBoardPointerDown(event, board)}
            onPointerMove={onBoardPointerMove}
            onPointerUp={onBoardPointerUp}
            onPointerCancel={onBoardPointerUp}
            onContextMenu={(event) => {
              if (board.kind !== "coin" && board.kind !== "top") return;
              event.preventDefault();
              openMenu(board.coin, boardKey(board));
            }}
            onKeyDown={(event) => onBoardKeyDown(event, board)}
          />
        ))}
      </div>
      <span className="lane-signpost-tabstop" tabIndex={0} aria-label="Pinned markets post" />
      {stale ? (
        <span className="lane-signpost-stale" data-signpost-stale="true">
          stale
        </span>
      ) : null}
      <AnimatePresence>
        {undo ? (
          <motion.div
            className="lane-signpost-undo"
            data-signpost-undo="true"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 4 }}
          >
            <span>Unpinned {undo.coin.symbol}</span>
            <button type="button" onClick={() => void restorePin()}>
              Undo
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveText}
      </div>
      {menu && scene
        ? createPortal(
            <div
              ref={menuRef}
              className="lane-signpost-menu"
              role="menu"
              aria-label={menu.coin.symbol}
              data-signpost-menu="true"
              data-positioned={menuBox ? "true" : "false"}
              style={
                menuBox
                  ? { left: menuBox.left, top: menuBox.top, width: menuBox.width }
                  : { left: 0, top: 0, visibility: "hidden" }
              }
              onKeyDown={onMenuKeyDown}
            >
              <button
                type="button"
                role="menuitem"
                className="lane-signpost-menu-item"
                onClick={() =>
                  void unpinCoin(
                    menu.coin,
                    pinned.findIndex((coin) => coin.coinId === menu.coin.coinId),
                  )
                }
              >
                <CoinGlyph coin={menu.coin} />
                Unpin {menu.coin.symbol}
              </button>
              <button
                type="button"
                role="menuitem"
                className="lane-signpost-menu-item"
                onClick={() => {
                  closeMenu(false);
                  openMarketplace(menu.coin.coinId);
                }}
              >
                <CoinGlyph coin={menu.coin} />
                Open in Marketplace
              </button>
              {menuBox ? (
                <span
                  className={
                    menuBox.placement === "above" ? "lane-signpost-menu-arrow is-down" : "lane-signpost-menu-arrow is-up"
                  }
                  style={{ left: menuBox.arrowLeft }}
                  aria-hidden="true"
                />
              ) : null}
            </div>,
            scene,
          )
        : null}
      {sheetOpen && scene
        ? createPortal(
            <PinnedSheet
              coins={pinned}
              quotes={market.quotes}
              onClose={() => setSheetOpen(false)}
              onOpen={(coinId) => {
                setSheetOpen(false);
                openMarketplace(coinId);
              }}
              onBrowse={() => {
                setSheetOpen(false);
                openMarketplace();
              }}
            />,
            scene,
          )
        : null}
    </nav>
  );
}

const SignpostBoardButton = memo(function SignpostBoardButton({
  board,
  index,
  pitch,
  width,
  stale,
  exiting,
  expanded,
  onActivate,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onContextMenu,
  onKeyDown,
}: {
  board: SignpostBoard;
  index: number;
  pitch: number;
  width: number;
  stale: boolean;
  exiting: boolean;
  expanded: boolean;
  onActivate: () => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}) {
  const coinBoard = board.kind === "coin" || board.kind === "top";
  const tone = coinBoard ? changeTone(board.quote?.change24h) : "flat";
  const price = coinBoard ? formatBoardPrice(board.quote?.price ?? null) : "";
  const change = coinBoard ? formatBoardChange(board.quote?.change24h ?? null) : "";
  const label =
    board.kind === "browse"
      ? "Browse the market"
      : board.kind === "more"
        ? "More"
        : board.kind === "overflow"
          ? `+${board.hidden}`
          : board.coin.symbol;
  const style = {
    top: BOARD_TOP_INSET + index * pitch,
    left: `calc(50% + ${BOARD_OFFSET}px)`,
    width,
    height: BOARD_HEIGHT,
    ["--board-rotate"]: `${boardRotation(index)}deg`,
  } as CSSProperties;

  return (
    <button
      type="button"
      className="lane-board"
      data-signpost-board="true"
      data-board-id={boardKey(board)}
      data-board-kind={board.kind}
      data-coin-id={coinBoard ? board.coin.coinId : undefined}
      data-tone={tone}
      data-exiting={exiting ? "true" : "false"}
      aria-label={boardAriaLabel(board)}
      aria-haspopup={coinBoard ? "menu" : undefined}
      aria-expanded={coinBoard ? expanded : undefined}
      style={style}
      onClick={onActivate}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={onContextMenu}
      onKeyDown={onKeyDown}
    >
      <span className="lane-board-border" aria-hidden="true" />
      <span className="lane-board-face" data-stale={stale ? "true" : "false"}>
        <span className="lane-board-nail" aria-hidden="true" />
        {coinBoard ? (
          <>
            <span className="lane-board-ticker">{label}</span>
            <span className="lane-board-price">{price}</span>
            <span className={`lane-board-change is-${tone}`}>{change}</span>
          </>
        ) : (
          <span className="lane-board-prompt">{label}</span>
        )}
      </span>
    </button>
  );
});

function CoinGlyph({ coin }: { coin: WatchlistCoin }) {
  if (coin.iconUrl) return <img src={coin.iconUrl} alt="" width={14} height={14} />;
  return <span className="lane-signpost-glyph">{coin.symbol.slice(0, 1)}</span>;
}

function PinnedSheet({
  coins,
  quotes,
  onClose,
  onOpen,
  onBrowse,
}: {
  coins: WatchlistCoin[];
  quotes: Array<{ id: string; price: number | null; change24h: number | null }>;
  onClose: () => void;
  onOpen: (coinId: string) => void;
  onBrowse: () => void;
}) {
  const byId = new Map(quotes.map((quote) => [quote.id, quote]));
  return (
    <div className="lane-signpost-sheet" data-signpost-sheet="true" role="dialog" aria-label="Pinned markets">
      <div className="lane-signpost-sheet-card">
        <div className="lane-signpost-sheet-head">
          <p>Pinned markets</p>
          <button type="button" onClick={onClose} aria-label="Close pinned markets">
            Close
          </button>
        </div>
        <ul>
          {coins.map((coin) => {
            const quote = byId.get(coin.coinId);
            return (
              <li key={coin.coinId}>
                <button type="button" onClick={() => onOpen(coin.coinId)}>
                  <span>{coin.symbol}</span>
                  <span>{formatBoardPrice(quote?.price ?? null)}</span>
                  <span>{formatBoardChange(quote?.change24h ?? null)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="lane-signpost-sheet-more" onClick={onBrowse}>
          Browse the market
        </button>
      </div>
    </div>
  );
}
