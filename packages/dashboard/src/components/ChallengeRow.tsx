import type { Challenge, ChallengeStatus } from "../types";
import { DifficultyTicks } from "./DifficultyTicks";

interface Props {
  challenge: Challenge;
  status?: ChallengeStatus;
  onReset: (id: string) => void;
  resetting: boolean;
}

export function ChallengeRow({ challenge, status, onReset, resetting }: Props) {
  const pillClass = !status
    ? "open"
    : !status.reachable
    ? "unreachable"
    : status.completed
    ? "done"
    : "open";
  const pillText = !status
    ? "loading"
    : !status.reachable
    ? "app unreachable"
    : status.completed
    ? "solved"
    : "open";

  return (
    <div className="row">
      <div className="row-main">
        <div className="row-id">{challenge.id}</div>
        <div className="row-title">{challenge.title}</div>
        <div className="row-meta">
          <span className="app-name">{challenge.appName}</span>
          <span>&middot;</span>
          <span>{challenge.category}</span>
        </div>
        {status?.lastResetAt && (
          <div className="last-reset">last reset {new Date(status.lastResetAt).toLocaleString()}</div>
        )}
      </div>
      <DifficultyTicks difficulty={challenge.difficulty} />
      <span className={`status-pill ${pillClass}`}>{pillText}</span>
      <div className="actions">
        <a className="btn primary" href={challenge.launchUrl} target="_blank" rel="noreferrer">
          Launch
        </a>
        <button className="btn" onClick={() => onReset(challenge.id)} disabled={resetting}>
          {resetting ? "Resetting\u2026" : "Reset"}
        </button>
      </div>
    </div>
  );
}
