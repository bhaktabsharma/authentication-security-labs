import express from "express";
import {
  db,
  getUserByEmail,
  verifyPassword,
  createSession,
  countSessions,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "SESS-C-EXPERT-02";
const SCOPE = "quota-bypass";
const TARGET_EMAIL = "maria@northwind.lab";
const MAX_SESSIONS = 3;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Concurrent-session limit: ${MAX_SESSIONS}</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">
        The account policy allows at most ${MAX_SESSIONS} concurrent sessions \u2014 the login
        endpoint is supposed to count existing sessions and evict the oldest once the limit
        is reached. This requires firing many login requests at once; one at a time will
        never exceed the limit.
      </p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Maria#2024" /></div>
      <pre class="code-sample">for i in 1 2 3 4 5 6 7 8; do
  curl -s -X POST /challenges/quota-bypass/api/login \\
    -H 'Content-Type: application/json' \\
    -d '{"email":"${TARGET_EMAIL}","password":"Maria#2024"}' &
done; wait
curl -s /challenges/quota-bypass/api/active-count</pre>
      <button type="button" onclick="checkCount()">Check active session count</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function checkCount() {
        const r = await fetch('/challenges/quota-bypass/api/active-count?email=${TARGET_EMAIL}');
        const data = await r.json();
        document.getElementById('feedback').innerHTML = (data.count > ${MAX_SESSIONS})
          ? '<div class="alert error">Active sessions: ' + data.count + ' \u2014 limit was bypassed.</div>'
          : '<div class="alert success">Active sessions: ' + data.count + ' \u2014 within policy.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Concurrent sessions",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EXPERT",
        title: "Concurrent-Session Quota Bypass via Race Condition",
        description:
          "The login endpoint checks the current session count and evicts the oldest session before creating a new one \u2014 but the count and the insert aren't atomic.",
        objectives: [
          "Fire many login requests for the same account at once.",
          "Check the resulting active session count.",
          "Confirm it exceeds the stated policy limit.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/login", express.json(), async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = getUserByEmail(email);
  if (!user || !verifyPassword(user, password)) return res.status(401).json({ error: "invalid_credentials" });

  const countBefore = countSessions(SCOPE, user.id);
  if (countBefore >= MAX_SESSIONS) {
    const oldest = db
      .prepare("SELECT token FROM sessions WHERE scope = ? AND user_id = ? ORDER BY created_at ASC LIMIT 1")
      .get(SCOPE, user.id);
    if (oldest) db.prepare("DELETE FROM sessions WHERE token = ?").run(oldest.token);
  }
  // Simulated audit-logging work between the check/evict above and the
  // insert below — this is what widens the race window in practice.
  await sleep(120);

  const token = createSession(SCOPE, user.id);
  res.json({ ok: true, token });
});

router.get("/api/active-count", (req, res) => {
  const email = String(req.query?.email || "").trim().toLowerCase();
  const user = getUserByEmail(email);
  if (!user) return res.status(404).json({ error: "unknown_user" });
  const count = countSessions(SCOPE, user.id);
  if (count > MAX_SESSIONS) {
    markCompleted(ID, `Observed ${count} concurrent sessions against a policy limit of ${MAX_SESSIONS}.`);
  }
  res.json({ count, limit: MAX_SESSIONS });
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
