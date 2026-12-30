import express from "express";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getSessionUser,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie, clearCookie } from "../cookies.js";
import { layout, scenarioBlock, accountPanel } from "../views.js";

const ID = "SESS-C-EASY-02";
const SCOPE = "logout-flaw";
const COOKIE = "sess_logout_flaw";
const TARGET_EMAIL = "maria@northwind.lab";

const router = express.Router();

// Tracks which tokens have had /api/logout called on them, purely so this
// challenge can confirm the *replayed* request happened after a logout —
// the vulnerability itself (the session row never being deleted) needs no
// such tracking on its own.
const loggedOutTokens = new Set();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Sign in</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Maria#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      <p style="font-size:0.82rem;margin-top:16px;">
        After signing in: open devtools and note the raw <code>${COOKIE}</code> cookie value, then click
        <strong>Log out</strong> on the account page, then replay a request using that same captured value.
      </p>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/logout-flaw/api/login', { email, password });
        if (ok && data.ok) window.location.href = '/challenges/logout-flaw/account';
        else document.getElementById('feedback').innerHTML = '<div class="alert error">Invalid credentials.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "Logout Doesn't Invalidate the Session",
        description:
          "Logging out clears the cookie in your browser, but see whether the session is actually destroyed on the server \u2014 or just hidden from you.",
        objectives: [
          "Sign in and capture the raw session cookie value.",
          "Log out normally through the UI.",
          "Replay a request using the captured (pre-logout) cookie value.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/login", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = getUserByEmail(email);
  if (!user || !verifyPassword(user, password)) return res.status(401).json({ error: "invalid_credentials" });
  const token = createSession(SCOPE, user.id);
  setCookie(res, COOKIE, token, { path: "/challenges/logout-flaw" });
  res.json({ ok: true });
});

router.get("/account", (req, res) => {
  const user = getSessionUser(SCOPE, parseCookies(req)[COOKIE]);
  if (!user) return res.redirect("/challenges/logout-flaw");
  res.send(
    layout({
      title: "My profile",
      scenario: scenarioBlock({ id: ID, difficulty: "EASY", title: "Logout Doesn't Invalidate the Session", description: "You are signed in." }),
      panel: accountPanel({
        user,
        extra: `<button class="secondary" style="margin-top:14px;" onclick="fetch('/challenges/logout-flaw/api/logout',{method:'POST'}).then(()=>location.href='/challenges/logout-flaw')">Log out</button>`,
      }),
    })
  );
});

router.post("/api/logout", express.json(), (req, res) => {
  const token = parseCookies(req)[COOKIE];
  // Vulnerable: only clears the cookie client-side. The session row is
  // never deleted or marked invalid on the server.
  if (token) loggedOutTokens.add(token);
  clearCookie(res, COOKIE, { path: "/challenges/logout-flaw" });
  res.json({ ok: true });
});

router.get("/api/whoami", (req, res) => {
  const token = parseCookies(req)[COOKIE];
  const user = getSessionUser(SCOPE, token);
  if (!user) return res.status(401).json({ error: "not_authenticated" });
  if (loggedOutTokens.has(token)) {
    markCompleted(ID, "A pre-logout session token still authenticated a request after logout.");
  }
  res.json({ email: user.email, role: user.role });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  clearChallengeState(ID);
  loggedOutTokens.clear();
}

export default { id: ID, router, status, reset };
