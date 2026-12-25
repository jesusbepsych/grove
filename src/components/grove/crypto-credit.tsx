import { COINGECKO_CREDIT, COINGECKO_HOME } from "@/lib/grove/crypto";

export function CryptoCredit({ className = "" }: { className?: string }) {
  return (
    <a
      href={COINGECKO_HOME}
      target="_blank"
      rel="noreferrer"
      className={`crypto-credit ${className}`.trim()}
      data-coingecko-credit=""
    >
      {COINGECKO_CREDIT}
    </a>
  );
}
