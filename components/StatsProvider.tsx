"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type Stats = {
  handledImages: number;
  totalCostUsd: number;
  runningJobs: number;
};

const defaultStats: Stats = {
  handledImages: 0,
  totalCostUsd: 0,
  runningJobs: 0,
};

const StatsContext = createContext<{
  stats: Stats;
  refresh: () => Promise<void>;
}>({
  stats: defaultStats,
  refresh: async () => {},
});

export function useStats() {
  return useContext(StatsContext);
}

export function pingStats() {
  window.dispatchEvent(new Event("ted-boss:stats"));
}

export function StatsProvider({ children }: { children: React.ReactNode }) {
  const [stats, setStats] = useState<Stats>(defaultStats);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as Stats;
      setStats(data);
    } catch {
      // keep last known stats
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const ms = stats.runningJobs > 0 ? 1000 : 4000;
    const timer = window.setInterval(() => {
      void refresh();
    }, ms);
    return () => window.clearInterval(timer);
  }, [refresh, stats.runningJobs]);

  useEffect(() => {
    const onRefresh = () => {
      void refresh();
    };
    window.addEventListener("ted-boss:stats", onRefresh);
    return () => window.removeEventListener("ted-boss:stats", onRefresh);
  }, [refresh]);

  return (
    <StatsContext.Provider value={{ stats, refresh }}>
      {children}
    </StatsContext.Provider>
  );
}
