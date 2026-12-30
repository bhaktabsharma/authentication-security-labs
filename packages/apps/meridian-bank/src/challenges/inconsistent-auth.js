import express from "express";
import { getUserByEmail, verifyPassword, markCompleted, clearChallengeState, getChallengeState } from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "AUTH-A-MED-02";
const CORRECT_ANSWER = "manager@meridian.lab";

const CANDIDATES = [
  "manager@meridian.lab",
  "alice@meridian.lab",
  "ops@meridian.lab",
  "legal@meridian.lab",
  "finance-team@meridian.lab",
  "support-desk@meridian.lab",
];

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Login response tester</h2>
      <table class="candidates">
        <thead><tr><th>Email</th><th>Test</th><th>Status</th><th>Body</th></tr></thead>
        <tbody>
          ${CANDIDATES.map(
            (email, i) => `
            <tr>
              <td><code>${email}</code></td>
              <td><button type="button" class="secondary" onclick="test('${email}', ${i})">Try login</button></td>
              <td id="status-${i}">&mdash;</td>
              <td id="body-${i}">&mdash;</td>
            </tr>`
          ).join("")}
        </tbody>
      </table>
      <div class="field">
        <label for="answer">Which account is real, valid and currently disabled?</label>
        <input id="answer" placeholder="email address" />
      </div>
      <button type="button" onclick="submitAnswer()">Submit</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function test(email, i) {
        const { status, data } = await postJSON('/challenges/inconsistent-auth/api/login', { email, password: 'probe' });
        document.getElementById('status-' + i).textContent = status;
        document.getElementById('body-' + i).textContent = JSON.stringify(data);
      }
      async function submitAnswer() {
        const email = document.getElementById('answer').value.trim();
        const { data } = await postJSON('/challenges/inconsistent-auth/api/identify', { email });
        const el = document.getElementById('feedback');
        el.innerHTML = data && data.ok
          ? '<div class="alert success">Correct.</div>'
          : '<div class="alert error">Not quite \u2014 look closely at status codes, not just message text.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Response tester",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "MEDIUM",
        title: "Inconsistent Authentication Responses",
        description:
          "One of these six accounts is real, valid, and was disabled pending a security review. The login endpoint never says 'disabled' \u2014 but it doesn't treat that account quite like the others either.",
        objectives: [
          "Try logging in to each candidate with any password.",
          "Compare HTTP status codes and response shapes, not just the text.",
          "Submit the one account you believe is disabled.",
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
  if (user && user.disabled) {
    return res.status(403).json({ error: "account_restricted" });
  }
  if (user && verifyPassword(user, password)) {
    return res.json({ ok: true });
  }
  // Unknown email and "known email, wrong password" are intentionally
  // identical in both status code and body.
  return res.status(401).json({ error: "invalid_credentials" });
});

router.post("/api/identify", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (email === CORRECT_ANSWER) {
    markCompleted(ID, "Correctly identified the disabled high-privilege account.");
    return res.json({ ok: true });
  }
  res.json({ ok: false });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}

function reset() {
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };
