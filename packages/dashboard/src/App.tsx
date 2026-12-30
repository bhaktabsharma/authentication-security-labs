import { useEffect, useMemo, useState, useCallback } from "react";
import { api } from "./api";
import type { Catalog, StatusMap } from "./types";
import { FilterRail } from "./components/FilterRail";
import { ChallengeRow } from "./components/ChallengeRow";

const STATUS_POLL_MS = 6000;

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [status, setStatus] = useState<StatusMap>({});
  const [search, setSearch] = useState("");
  const [activeCategories, setActiveCategories] = useState<Set<string>>(new Set());
  const [activeDifficulties, setActiveDifficulties] = useState<Set<string>>(new Set());
  const [resettingIds, setResettingIds] = useState<Set<string>>(new Set());
  const [resettingAll, setResettingAll] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getCatalog()
      .then(setCatalog)
      .catch((e) => setLoadError(String(e.message || e)));
  }, []);

  const refreshStatus = useCallback(() => {
    api.getStatus().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    refreshStatus();
    const t = setInterval(refreshStatus, STATUS_POLL_MS);
    return () => clearInterval(t);
  }, [refreshStatus]);

  const toggleCategory = (id: string) => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const toggleDifficulty = (d: string) => {
    setActiveDifficulties((prev) => {
      const next = new Set(prev);
      next.has(d) ? next.delete(d) : next.add(d);
      return next;
    });
  };

  const handleReset = async (id: string) => {
    setResettingIds((prev) => new Set(prev).add(id));
    try {
      await api.resetChallenge(id);
      await refreshStatus();
    } finally {
      setResettingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleResetAll = async () => {
    setResettingAll(true);
    try {
      await api.resetAll();
      await refreshStatus();
    } finally {
      setResettingAll(false);
    }
  };

  const filtered = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    return catalog.challenges.filter((c) => {
      if (activeCategories.size && !activeCategories.has(c.category)) return false;
      if (activeDifficulties.size && !activeDifficulties.has(c.difficulty)) return false;
      if (q && !(c.id.toLowerCase().includes(q) || c.title.toLowerCase().includes(q) || c.appName.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [catalog, search, activeCategories, activeDifficulties]);

  if (loadError) {
    return (
      <div style={{ padding: 40, color: "#c15a5a", fontFamily: "sans-serif" }}>
        Could not reach lab-api ({loadError}). Confirm it is running and
        VITE_LAB_API_URL is correct.
      </div>
    );
  }
  if (!catalog) {
    return <div style={{ padding: 40, color: "#8a93a1", fontFamily: "sans-serif" }}>Loading catalog\u2026</div>;
  }

  const solvedCount = catalog.challenges.filter((c) => status[c.id]?.completed).length;

  return (
    <div className="shell">
      <FilterRail
        categories={catalog.categories}
        search={search}
        onSearch={setSearch}
        activeCategories={activeCategories}
        onToggleCategory={toggleCategory}
        activeDifficulties={activeDifficulties}
        onToggleDifficulty={toggleDifficulty}
        onResetAll={handleResetAll}
        resettingAll={resettingAll}
      />
      <main className="content">
        <div className="content-header">
          <h1>Challenge directory</h1>
          <span className="content-count">
            {filtered.length} shown &middot; {solvedCount}/{catalog.challenges.length} solved
          </span>
        </div>
        {filtered.length === 0 && <div className="empty-state">No challenges match the current filters.</div>}
        {filtered.map((c) => (
          <ChallengeRow
            key={c.id}
            challenge={c}
            status={status[c.id]}
            onReset={handleReset}
            resetting={resettingIds.has(c.id)}
          />
        ))}
      </main>
    </div>
  );
}
