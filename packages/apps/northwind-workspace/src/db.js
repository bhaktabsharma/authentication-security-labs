import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "northwind-workspace.sqlite"));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    role_snapshot TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT,
    kind TEXT NOT NULL DEFAULT 'current',
    client_chosen INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS challenge_state (
    challenge_id TEXT PRIMARY KEY,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    notes TEXT
  );
`);

export const SEED_USERS = [
  { email: "admin@northwind.lab", password: "Nw!7kR2#mZ9qV", displayName: "IT Administrator", role: "admin" },
  { email: "maria@northwind.lab", password: "Maria#2024", displayName: "Maria Santos", role: "employee" },
  { email: "contractor@northwind.lab", password: "Contract0r!", displayName: "J. Okafor (Contractor)", role: "admin" },
  { email: "legacy-user@northwind.lab", password: "Legacy#2024", displayName: "Legacy Account", role: "employee" },
];

export function seedAll() {
  for (const u of SEED_USERS) {
    const hash = bcrypt.hashSync(u.password, 10);
    db.prepare(
      `INSERT INTO users (email, password_hash, display_name, role)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         password_hash = excluded.password_hash,
         display_name = excluded.display_name,
         role = excluded.role`
    ).run(u.email, hash, u.displayName, u.role);
  }
}
seedAll();

export function getUserByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(String(email).trim().toLowerCase());
}
export function getUserById(id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}
export function verifyPassword(user, plaintextPassword) {
  return bcrypt.compareSync(plaintextPassword, user.password_hash);
}
export function setUserRole(userId, role) {
  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, userId);
}
export function resetUserRoleByEmail(email) {
  const seed = SEED_USERS.find((u) => u.email === email);
  if (!seed) return;
  const user = getUserByEmail(email);
  if (user) setUserRole(user.id, seed.role);
}

// --- Sessions ---------------------------------------------------------
// `scope` doubles as the challenge id for reset purposes and as the cookie
// name prefix, so sessions never leak between challenges sharing this app.

export function createSession(scope, userId, { expiresInMs = null, roleSnapshot = null } = {}) {
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = expiresInMs ? new Date(Date.now() + expiresInMs).toISOString() : null;
  db.prepare(
    "INSERT INTO sessions (token, scope, user_id, role_snapshot, expires_at) VALUES (?, ?, ?, ?, ?)"
  ).run(token, scope, userId, roleSnapshot, expiresAt);
  return token;
}

export function getRawSession(scope, token) {
  if (!token) return null;
  return db.prepare("SELECT * FROM sessions WHERE token = ? AND scope = ?").get(token, scope);
}

/** Resolves a session to its user — deliberately ignores expires_at unless `enforceExpiry` is passed, so each challenge controls whether expiry is actually checked. */
export function getSessionUser(scope, token, { enforceExpiry = false } = {}) {
  const row = getRawSession(scope, token);
  if (!row) return null;
  if (enforceExpiry && row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return null;
  }
  return getUserById(row.user_id);
}

export function countSessions(scope, userId) {
  return db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE scope = ? AND user_id = ?").get(scope, userId).n;
}

export function deleteSession(scope, token) {
  db.prepare("DELETE FROM sessions WHERE scope = ? AND token = ?").run(scope, token);
}

export function clearSessionsForScope(scope) {
  db.prepare("DELETE FROM sessions WHERE scope = ?").run(scope);
}

export function upsertSession(scope, token, userId, expiresInMs) {
  const expiresAt = new Date(Date.now() + expiresInMs).toISOString();
  db.prepare(
    `INSERT INTO sessions (token, scope, user_id, expires_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET expires_at = excluded.expires_at`
  ).run(token, scope, userId, expiresAt);
}

// --- Challenge completion state ----------------------------------------

export function markCompleted(challengeId, notes) {
  db.prepare(
    `INSERT INTO challenge_state (challenge_id, completed, completed_at, notes)
     VALUES (?, 1, datetime('now'), ?)
     ON CONFLICT(challenge_id) DO UPDATE SET
       completed = 1, completed_at = datetime('now'), notes = excluded.notes`
  ).run(challengeId, notes || null);
}
export function getChallengeState(challengeId) {
  return db.prepare("SELECT * FROM challenge_state WHERE challenge_id = ?").get(challengeId);
}
export function clearChallengeState(challengeId) {
  db.prepare("DELETE FROM challenge_state WHERE challenge_id = ?").run(challengeId);
}
