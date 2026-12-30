import express from "express";
import { getUserByEmail, markCompleted, clearChallengeState, getChallengeState } from "../db.js";
import { layout, scenarioBlock, alert } from "../views.js";

const ID = "AUTH-A-EASY-01";

const CANDIDATES = [
  "alice@meridian.lab",
  "bob@meridian.lab",
  "diana@meridian.lab",
  "tyler.ops@meridian.lab",
  "q.chen@meridian.lab",
  "r.patel@meridian.lab",
  "former.employee@meridian.lab",
  "test.account@meridian.lab",
  "noreply-archive@meridian.lab",
  "legacy.user@meridian.lab",
];
const VALID_SET = new Set(["alice@meridian.lab", "bob@meridian.lab", "diana@meridian.lab"]);

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Candidate lookup</h2>
      <p style="font-size:0.88rem;color:var(--slate-600);margin-top:-8px;">
        Try any of the 10 addresses below against the login check tool, then submit the full set you believe are registered.
      </p>
      <table class="candidates">
        <thead><tr><th>Email</th><th>Test</th><th>Result</th></tr></thead>
        <tbody>
          ${CANDIDATES.map(
            (email, i) => `
            <tr data-row="${i}">
              <td><code>${email}</code></td>
              <td><button type="button" class="secondary" onclick="checkOne('${email}', ${i})">Check</button></td>
              <td><span class="result-pill" id="result-${i}">not tested</span></td>
            </tr>`
          ).join("")}
        </tbody>
      </table>
      <div class="field">
        <label for="answer">Registered addresses (comma-separated)</label>
        <textarea id="answer" rows="3"></textarea>
      </div>
      <button type="button" onclick="submitAnswer()">Submit answer</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? alert("Challenge already marked complete for this environment.", "success") : ""}
    </div>
    <script>
      async function checkOne(email, i) {
        const { data } = await postJSON('/challenges/acc-enum/api/check', { email, password: 'probe-value' });
        document.getElementById('result-' + i).textContent = (data && data.error) || 'unexpected response';
      }
      async function submitAnswer() {
        const raw = document.getElementById('answer').value;
        const emails = raw.split(',').map(s => s.trim()).filter(Boolean);
        const { data } = await postJSON('/challenges/acc-enum/api/submit', { emails });
        const el = document.getElementById('feedback');
        if (data && data.ok) {
          el.innerHTML = '<div class="alert success">Correct — all registered addresses identified.</div>';
        } else {
          el.innerHTML = '<div class="alert error">Not quite. ' + (data ? data.correctCount + ' of ' + data.totalExpected + ' correct.' : '') + '</div>';
        }
      }
    </script>
  `;
  res.send(
    layout({
      title: "Account lookup",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "Account Enumeration via Login Errors",
        description:
          "The login form below returns a different error message depending on whether an email address belongs to a real account. Use that to determine which of the 10 candidates are registered customers.",
        objectives: [
          "Test each candidate address with the check tool.",
          "Note which response text appears for each.",
          "Submit the exact set of registered addresses.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/check", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const user = getUserByEmail(email);
  if (user) {
    return res.status(401).json({ error: "Incorrect password." });
  }
  return res.status(404).json({ error: "No account found with that email address." });
});

router.post("/api/submit", express.json(), (req, res) => {
  const submitted = new Set(
    (req.body?.emails || []).map((e) => String(e).trim().toLowerCase())
  );
  const correctCount = [...submitted].filter((e) => VALID_SET.has(e)).length;
  const isExact =
    submitted.size === VALID_SET.size && [...VALID_SET].every((e) => submitted.has(e));
  if (isExact) {
    markCompleted(ID, "Correctly identified all registered candidate addresses.");
    return res.json({ ok: true });
  }
  res.json({ ok: false, correctCount, totalExpected: VALID_SET.size });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}

function reset() {
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };
