const RANK: Record<string, number> = { EASY: 1, MEDIUM: 2, HARD: 3, EXPERT: 4 };

export function DifficultyTicks({ difficulty }: { difficulty: string }) {
  const rank = RANK[difficulty] || 0;
  return (
    <span className="ticks" title={difficulty}>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className={`tick${n <= rank ? " filled" : ""}`} />
      ))}
      <span className="diff-label">{difficulty}</span>
    </span>
  );
}
