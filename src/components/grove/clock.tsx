import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useGrove } from "@/lib/grove/store";

const ClockContext = createContext<Date | null>(null);

export function ClockProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    void useGrove.persist.rehydrate();
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return <ClockContext.Provider value={now}>{children}</ClockContext.Provider>;
}

export function useNow(): Date | null {
  return useContext(ClockContext);
}
