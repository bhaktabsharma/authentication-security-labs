import express from "express";
import crypto from "node:crypto";
import {
  db,
  getUserByEmail,
  verifyPassword,
  getUserById,
  markCompleted,
  clearChallengeState,
  getChallengeState,
  clearSessionsForScope,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock, accountPanel } from "../views.js";

const ID = "SESS-C-EASY-01";
const SCOPE = "session-fixation";
const COOKIE = "sess_fixation";
const TARGET_EMAIL = "maria@northwind.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Step 1 \u2014 plant a token (as the attacker)</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">Pick any identifier. In the real world this would be smuggled to the victim via a crafted link or a pre-set cookie.</p>
      <div class="field"><label>Chosen token</label><input id="plantedToken" value="attackerchosen1234" /></div>
      <h2 style="margin-top:22px;">Step 2 \u2014 the victim logs in (simulated)</h2>
      <div class="field"><label>Victim email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Victim password</label><input id="password" value="Maria#2024" /></div>
      <button type="button" onclick="victimLogin()">Simulate victim login with planted token</button>
      <h2 style="margin-top:22px;">Step 3 \u2014 use the planted token (as the attacker)</h2>
      <button type="button" onclick="attackerAccess()">Access /account using the planted token</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function victimLogin() {
        const existingToken = document.getElementById('plantedToken').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/session-fixation/api/login', { email, password, existingToken });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">Victim authenticated. Server accepted the pre-chosen token.</div>'
          : '<div class="alert error">Login failed.</div>';
      }
      function attackerAccess() {
        // A real attacker simply sets their own browser's cookie jar to the
        // token they already chose, then visits the account page normally —
        // fetch() cannot set the Cookie header directly, but a normal
        // navigation sends whatever is in document.cookie.
        const token = document.getElementById('plantedToken').value;
        document.cookie = '${COOKIE}=' + encodeURIComponent(token) + '; path=/challenges/session-fixation';
        window.location.href = '/challenges/session-fixation/account';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Session fixation",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "Session Fixation",
        description:
          "The login endpoint accepts a client-supplied session token instead of always minting its own. If an attacker can get a victim to authenticate using a token the attacker already chose, the attacker ends up with a valid authenticated session.",
        objectives: [
          "Choose a session token value yourself.",
          "Have the victim log in while that token is already in play.",
          "Use the same token afterward to access the account without ever knowing the password.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/login", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const existingToken = req.body?.existingToken ? String(req.body.existingToken) : null;
  const user = getUserByEmail(email);
  if (!user || !verifyPassword(user, password)) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  // Vulnerable: honors a client-chosen token instead of always generating
  // its own, and does not rotate the identifier on privilege change (login).
  const token =
    existingToken && /^[a-zA-Z0-9_-]{4,64}$/.test(existingToken)
      ? existingToken
      : crypto.randomBytes(24).toString("hex");
  const clientChosen = token === existingToken ? 1 : 0;
  db.prepare(
    `INSERT INTO sessions (token, scope, user_id, client_chosen) VALUES (?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id, client_chosen = excluded.client_chosen`
  ).run(token, SCOPE, user.id, clientChosen);
  setCookie(res, COOKIE, token, { path: "/challenges/session-fixation" });
  res.json({ ok: true });
});

router.get("/account", (req, res) => {
  const token = parseCookies(req)[COOKIE];
  const row = db.prepare("SELECT * FROM sessions WHERE token = ? AND scope = ?").get(token, SCOPE);
  if (!row) return res.status(401).json({ error: "not_authenticated" });
  const user = getUserById(row.user_id);
  if (row.client_chosen) {
    markCompleted(ID, "Attacker-chosen token authenticated the victim's session.");
  }
  res.send(
    layout({
      title: "My profile",
      scenario: scenarioBlock({ id: ID, difficulty: "EASY", title: "Session Fixation", description: "Accessed via a planted token." }),
      panel: accountPanel({ user, heading: "Employee profile" }),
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
