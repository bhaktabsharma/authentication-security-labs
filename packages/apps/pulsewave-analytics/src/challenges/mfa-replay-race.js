import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getPendingLogin,
  markPendingUsed,
  incrementPendingConsumed,
  createPendingLogin,
  clearSessionsForScope,
  clearPendingLogins,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-EXPERT-01";
const SCOPE = "mfa-replay-race";
const TARGET_EMAIL = "nina@pulsewave.lab";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Reachable only by scripting concurrent requests</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">
        The verify endpoint checks the code and marks it used in two separate steps instead of one
        atomic operation. A single correct code should never create two sessions.
      </p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Nina#2024" /></div>
      <button type="button" onclick="login()">Start login</button>
      <pre class="code-sample" id="pendingBox" style="display:none;margin-top:14px;"></pre>
      <pre class="code-sample" style="margin-top:14px;">POST /challenges/mfa-replay-race/api/verify-code
{ "pendingId": "...", "code": "..." }  \u2014 fire this twice, concurrently</pre>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data } = await postJSON('/challenges/mfa-replay-race/api/login', { email, password });
        document.getElementById('pendingBox').style.display = 'block';
        document.getElementById('pendingBox').textContent = JSON.stringify(data, null, 2);
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EXPERT",
        title: "MFA Code Replay via a Verify/Consume Race",
        description:
          "One valid code should authenticate exactly one session. Check whether firing the same code twice at once lets both through.",
        objectives: [
          "Complete the password step and obtain the code (echoed here for testing).",
          "Fire two concurrent verify-code requests using that one code.",
          "Confirm whether both were honored.",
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
  const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  const pendingId = createPendingLogin(SCOPE, user.id, code);
  res.json({ ok: true, pendingId, code });
});

router.post("/api/verify-code", express.json(), async (req, res) => {
  const { pendingId, code } = req.body || {};
  const pending = getPendingLogin(SCOPE, pendingId);
  if (!pending) return res.status(404).json({ error: "unknown_pending_login" });
  if (pending.used) return res.status(409).json({ error: "already_used" });
  if (String(code) !== pending.code) return res.status(401).json({ error: "invalid_code" });

  // Simulated session-creation work widens the race window.
  await sleep(150);

  const token = createSession(SCOPE, pending.user_id, { mfaVerified: 1 });
  const consumedCount = incrementPendingConsumed(pending.id);
  markPendingUsed(pending.id);

  if (consumedCount >= 2) {
    markCompleted(ID, "A single MFA code was honored by two concurrent verify requests, each creating its own session.");
  }
  res.json({ ok: true, token, consumedCount });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  clearPendingLogins(SCOPE);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };
