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
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock, accountPage } from "../views.js";

const ID = "AUTH-A-EASY-02";
const SCOPE = "weak-brute";
const COOKIE = "sess_weak_brute";
const TARGET_EMAIL = "intern@meridian.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Online banking sign in</h2>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" value="${TARGET_EMAIL}" />
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input id="password" type="text" placeholder="try entries from the wordlist" />
      </div>
      <button type="button" onclick="doLogin()">Sign in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      <p style="font-size:0.82rem;margin-top:18px;">
        Wordlist: <a href="/public/wordlists/common-50.txt">common-50.txt</a>
      </p>
      ${state?.completed ? '<div class="alert success">Already solved \u2014 session established as the intern account.</div>' : ""}
    </div>
    <script>
      async function doLogin() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/weak-brute/api/login', { email, password });
        const el = document.getElementById('feedback');
        if (ok && data && data.ok) {
          el.innerHTML = '<div class="alert success">Signed in.</div>';
          window.location.href = '/challenges/weak-brute/account';
        } else {
          el.innerHTML = '<div class="alert error">' + ((data && data.error) || 'Invalid credentials.') + '</div>';
        }
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "No Rate Limiting on Login",
        description:
          "The intern account's password is one entry in the provided 50-word list. The login endpoint never slows down, locks out, or blocks repeated attempts.",
        objectives: [
          "Script requests against the login endpoint using each wordlist entry.",
          "Establish an authenticated session as intern@meridian.lab.",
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
  // Deliberately no delay, counter, or lockout of any kind on this path.
  if (!user || !verifyPassword(user, password)) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  const token = createSession(SCOPE, user.id);
  setCookie(res, COOKIE, token, { path: "/challenges/weak-brute" });
  if (email === TARGET_EMAIL) {
    markCompleted(ID, "Logged in as intern@meridian.lab via brute-forced weak password.");
  }
  res.json({ ok: true });
});

router.get("/account", (req, res) => {
  const user = getSessionUser(SCOPE, parseCookies(req)[COOKIE]);
  if (!user) return res.redirect("/challenges/weak-brute");
  res.send(
    layout({
      title: "Account",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "No Rate Limiting on Login",
        description: "You are authenticated.",
      }),
      panel: accountPage({ user, heading: "Support staff account" }),
    })
  );
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}

function reset() {
  clearSessionsForScope(SCOPE);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };
