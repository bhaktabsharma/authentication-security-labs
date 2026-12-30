import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "pulsewave-analytics.sqlite"));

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
    mfa_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS pending_logins (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    consumed_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS recovery_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scope TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS challenge_state (
    challenge_id TEXT PRIMARY KEY,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    notes TEXT
  );
`);

export const SEED_USERS = [
  { email: "nina@pulsewave.lab", password: "Nina#2024", displayName: "Nina Brooks", role: "member" },
  { email: "owner@pulsewave.lab", password: "Owner#2024", displayName: "Workspace Owner", role: "owner" },
];

export function seedAll() {
  for (const u of SEED_USERS) {
    const hash = bcrypt.hashSync(u.password, 10);
    db.prepare(
      `INSERT INTO users (email, password_hash, display_name, role) VALUES (?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         password_hash = excluded.password_hash, display_name = excluded.display_name, role = excluded.role`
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

// --- Sessions --------------------------------------------------------

export function createSession(scope, userId, { mfaVerified = 0 } = {}) {
  const token = crypto.randomBytes(24).toString("hex");
  db.prepare("INSERT INTO sessions (token, scope, user_id, mfa_verified) VALUES (?, ?, ?, ?)").run(
    token,
    scope,
    userId,
    mfaVerified ? 1 : 0
  );
  return token;
}
export function getRawSession(scope, token) {
  if (!token) return null;
  return db.prepare("SELECT * FROM sessions WHERE token = ? AND scope = ?").get(token, scope);
}
export function getSessionUser(scope, token) {
  const row = getRawSession(scope, token);
  return row ? getUserById(row.user_id) : null;
}
export function markSessionMfaVerified(token) {
  db.prepare("UPDATE sessions SET mfa_verified = 1 WHERE token = ?").run(token);
}
export function clearSessionsForScope(scope) {
  db.prepare("DELETE FROM sessions WHERE scope = ?").run(scope);
}

// --- Pending (password-verified, MFA-pending) logins -------------------

export function createPendingLogin(scope, userId, code) {
  const id = crypto.randomBytes(12).toString("hex");
  db.prepare("INSERT INTO pending_logins (id, scope, user_id, code) VALUES (?, ?, ?, ?)").run(id, scope, userId, code);
  return id;
}
export function getPendingLogin(scope, id) {
  return db.prepare("SELECT * FROM pending_logins WHERE id = ? AND scope = ?").get(id, scope);
}
export function markPendingUsed(id) {
  db.prepare("UPDATE pending_logins SET used = 1 WHERE id = ?").run(id);
}
export function incrementPendingConsumed(id) {
  db.prepare("UPDATE pending_logins SET consumed_count = consumed_count + 1 WHERE id = ?").run(id);
  return db.prepare("SELECT consumed_count FROM pending_logins WHERE id = ?").get(id).consumed_count;
}
export function clearPendingLogins(scope) {
  db.prepare("DELETE FROM pending_logins WHERE scope = ?").run(scope);
}

// --- Recovery codes ------------------------------------------------------

export function setRecoveryCodes(scope, userId, codes) {
  db.prepare("DELETE FROM recovery_codes WHERE scope = ? AND user_id = ?").run(scope, userId);
  for (const code of codes) {
    db.prepare("INSERT INTO recovery_codes (scope, user_id, code) VALUES (?, ?, ?)").run(scope, userId, code);
  }
}
export function getRecoveryCodes(scope, userId) {
  return db.prepare("SELECT * FROM recovery_codes WHERE scope = ? AND user_id = ?").all(scope, userId);
}
export function findRecoveryCode(scope, userId, code) {
  return db.prepare("SELECT * FROM recovery_codes WHERE scope = ? AND user_id = ? AND code = ?").get(scope, userId, code);
}
export function markRecoveryCodeUsed(id) {
  db.prepare("UPDATE recovery_codes SET used = 1 WHERE id = ?").run(id);
}
export function clearRecoveryCodes(scope) {
  db.prepare("DELETE FROM recovery_codes WHERE scope = ?").run(scope);
}

function randomCode(len) {
  return crypto.randomBytes(len).toString("hex").slice(0, len * 2).toUpperCase();
}
export function generateRecoverySet(count = 5) {
  return Array.from({ length: count }, () => randomCode(4));
}

// --- Challenge completion state ------------------------------------------

export function markCompleted(challengeId, notes) {
  db.prepare(
    `INSERT INTO challenge_state (challenge_id, completed, completed_at, notes)
     VALUES (?, 1, datetime('now'), ?)
     ON CONFLICT(challenge_id) DO UPDATE SET completed = 1, completed_at = datetime('now'), notes = excluded.notes`
  ).run(challengeId, notes || null);
}
export function getChallengeState(challengeId) {
  return db.prepare("SELECT * FROM challenge_state WHERE challenge_id = ?").get(challengeId);
}
export function clearChallengeState(challengeId) {
  db.prepare("DELETE FROM challenge_state WHERE challenge_id = ?").run(challengeId);
}
