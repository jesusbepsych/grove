import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useGrove } from "@/lib/grove/store";

const ClockContext = createContext<Date | null>(null);

export function ClockProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = () => {
      const next = new Date();
      setNow(next);
      useGrove.getState().settleRuns(next);
    };
    setNow(new Date());
    void useGrove.persist.rehydrate().finally(() => {
      if (alive) tick();
    });
    const timer = window.setInterval(() => {
      if (useGrove.persist.hasHydrated()) tick();
    }, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return <ClockContext.Provider value={now}>{children}</ClockContext.Provider>;
}

export function useNow(): Date | null {
  return useContext(ClockContext);
}
