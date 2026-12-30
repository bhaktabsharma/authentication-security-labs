import type { CategoryInfo } from "../types";

const DIFFICULTIES = ["EASY", "MEDIUM", "HARD", "EXPERT"];

interface Props {
  categories: CategoryInfo[];
  search: string;
  onSearch: (v: string) => void;
  activeCategories: Set<string>;
  onToggleCategory: (id: string) => void;
  activeDifficulties: Set<string>;
  onToggleDifficulty: (d: string) => void;
  onResetAll: () => void;
  resettingAll: boolean;
}

export function FilterRail({
  categories,
  search,
  onSearch,
  activeCategories,
  onToggleCategory,
  activeDifficulties,
  onToggleDifficulty,
  onResetAll,
  resettingAll,
}: Props) {
  return (
    <aside className="rail">
      <div className="brand">Authentication-Security-Labs</div>
      <div className="brand-sub">local authenticated-flow testing lab</div>

      <div className="rail-section">
        <div className="rail-label">Search</div>
        <input
          className="search-input"
          placeholder="id, title, app\u2026"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>

      <div className="rail-section">
        <div className="rail-label">Category</div>
        {categories.map((c) => (
          <label key={c.id} className={`check-row${activeCategories.has(c.id) ? " active" : ""}`}>
            <input
              type="checkbox"
              checked={activeCategories.has(c.id)}
              onChange={() => onToggleCategory(c.id)}
            />
            {c.letter}. {c.label}
          </label>
        ))}
      </div>

      <div className="rail-section">
        <div className="rail-label">Difficulty</div>
        {DIFFICULTIES.map((d) => (
          <label key={d} className={`check-row${activeDifficulties.has(d) ? " active" : ""}`}>
            <input
              type="checkbox"
              checked={activeDifficulties.has(d)}
              onChange={() => onToggleDifficulty(d)}
            />
            {d}
          </label>
        ))}
      </div>

      <div className="rail-section">
        <button className="reset-all-btn" onClick={onResetAll} disabled={resettingAll}>
          {resettingAll ? "Resetting all\u2026" : "Reset all challenges"}
        </button>
      </div>
    </aside>
  );
}
