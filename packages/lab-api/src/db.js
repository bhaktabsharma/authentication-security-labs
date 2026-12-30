import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "lab-api.sqlite"));

db.exec(`
  CREATE TABLE IF NOT EXISTS reset_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id TEXT NOT NULL,
    reset_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export function recordReset(challengeId) {
  db.prepare("INSERT INTO reset_log (challenge_id) VALUES (?)").run(challengeId);
}

export function lastResetAt(challengeId) {
  const row = db
    .prepare(
      "SELECT reset_at FROM reset_log WHERE challenge_id = ? ORDER BY id DESC LIMIT 1"
    )
    .get(challengeId);
  return row ? row.reset_at : null;
}
