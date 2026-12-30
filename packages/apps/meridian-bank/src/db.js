import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "meridian-bank.sqlite"));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    disabled INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS challenge_state (
    challenge_id TEXT PRIMARY KEY,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS reset_flows (
    id TEXT PRIMARY KEY,
    challenge_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    otp_verified_at TEXT,
    used INTEGER NOT NULL DEFAULT 0,
    consumed_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

/**
 * Seed accounts. Passwords here are intentionally real, working
 * credentials for a synthetic lab — nothing here maps to any real
 * person or institution.
 */
export const SEED_USERS = [
  { email: "admin@meridian.lab", password: "Mn!9xQ2#vK7pL4rT", displayName: "System Administrator", role: "admin" },
  { email: "security-officer@meridian.lab", password: "Zp8#Lw3$Rk9vTq2M", displayName: "Security Officer", role: "staff" },
  { email: "manager@meridian.lab", password: "Gh4@Nb6%Ds1fYc8J", displayName: "Branch Manager", role: "manager", disabled: true },
  { email: "bob@meridian.lab", password: "Passw0rd!", displayName: "Bob Whitfield", role: "customer" },
  { email: "diana@meridian.lab", password: "Fin@nce!99", displayName: "Diana Ortiz", role: "staff" },
  { email: "priya@meridian.lab", password: "Pr1ya$ecure", displayName: "Priya Nair", role: "customer" },
  { email: "intern@meridian.lab", password: "sunshine1", displayName: "Support Intern", role: "staff" },
  { email: "support-agent@meridian.lab", password: "Support#2024", displayName: "Support Agent", role: "staff" },
  { email: "alice@meridian.lab", password: "Alice#2024", displayName: "Alice Chen", role: "customer" },
];

export function seedAll() {
  for (const u of SEED_USERS) {
    const hash = bcrypt.hashSync(u.password, 10);
    db.prepare(
      `INSERT INTO users (email, password_hash, display_name, role, disabled)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         password_hash = excluded.password_hash,
         display_name = excluded.display_name,
         role = excluded.role,
         disabled = excluded.disabled`
    ).run(u.email, hash, u.displayName, u.role, u.disabled ? 1 : 0);
  }
}
seedAll();

export function getUserByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(String(email).trim().toLowerCase());
}

export function getUserById(id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export function setUserPassword(userId, plaintextPassword) {
  const hash = bcrypt.hashSync(plaintextPassword, 10);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, userId);
}

export function resetUserPasswordByEmail(email) {
  const seed = SEED_USERS.find((u) => u.email === email);
  if (!seed) return;
  const user = getUserByEmail(email);
  if (user) setUserPassword(user.id, seed.password);
}

export function verifyPassword(user, plaintextPassword) {
  return bcrypt.compareSync(plaintextPassword, user.password_hash);
}

// --- Sessions -------------------------------------------------------------
// Each challenge uses its own cookie "scope" so sessions never leak between
// otherwise-unrelated challenges that happen to share this process.

export function createSession(scope, userId) {
  const token = crypto.randomBytes(24).toString("hex");
  db.prepare("INSERT INTO sessions (token, scope, user_id) VALUES (?, ?, ?)").run(token, scope, userId);
  return token;
}

export function getSessionUser(scope, token) {
  if (!token) return null;
  const row = db.prepare("SELECT * FROM sessions WHERE token = ? AND scope = ?").get(token, scope);
  if (!row) return null;
  return getUserById(row.user_id);
}

export function clearSessionsForScope(scope) {
  db.prepare("DELETE FROM sessions WHERE scope = ?").run(scope);
}

// --- Challenge completion state -------------------------------------------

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

// --- Reset flows (password-reset / OTP style challenges) ------------------

export function createResetFlow(challengeId, userId, code) {
  const id = crypto.randomBytes(12).toString("hex");
  db.prepare(
    "INSERT INTO reset_flows (id, challenge_id, user_id, code) VALUES (?, ?, ?, ?)"
  ).run(id, challengeId, userId, code);
  return id;
}

export function getResetFlow(challengeId, flowId) {
  return db.prepare("SELECT * FROM reset_flows WHERE id = ? AND challenge_id = ?").get(flowId, challengeId);
}

export function markFlowVerified(flowId) {
  db.prepare("UPDATE reset_flows SET otp_verified_at = datetime('now') WHERE id = ?").run(flowId);
}

export function markFlowUsed(flowId) {
  db.prepare("UPDATE reset_flows SET used = 1 WHERE id = ?").run(flowId);
}

export function incrementFlowConsumed(flowId) {
  db.prepare("UPDATE reset_flows SET consumed_count = consumed_count + 1 WHERE id = ?").run(flowId);
  return db.prepare("SELECT consumed_count FROM reset_flows WHERE id = ?").get(flowId).consumed_count;
}

export function clearResetFlows(challengeId) {
  db.prepare("DELETE FROM reset_flows WHERE challenge_id = ?").run(challengeId);
}
