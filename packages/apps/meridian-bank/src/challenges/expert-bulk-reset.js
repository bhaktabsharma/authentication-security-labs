import express from "express";
import {
  getUserByEmail,
  setUserPassword,
  resetUserPasswordByEmail,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "AUTH-A-EXPERT-02";
const TARGET_EMAIL = "security-officer@meridian.lab";
export const INTERNAL_RECOVERY_PATH = "/internal-tools/account-recovery";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Account recovery</h2>
      <p style="font-size:0.9rem;color:var(--ink-600);">
        For account recovery, customers and staff are directed to
        <a href="/support">Meridian Bank Support</a>. There is no public self-service
        reset for staff accounts such as <code>${TARGET_EMAIL}</code>.
      </p>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
  `;
  res.send(
    layout({
      title: "Account recovery",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EXPERT",
        title: "Unauthenticated Internal Support Tool",
        description:
          "Meridian Bank's phone-support team has an internal account-recovery tool. It was never meant to be reachable from outside the corporate network \u2014 and it checks for that the wrong way.",
        objectives: [
          "Locate the internal support tool's endpoint.",
          "Determine what it actually checks to decide a request is internal.",
          `Force a password reset for ${TARGET_EMAIL} and sign in.`,
        ],
      }),
      panel,
    })
  );
});

/**
 * Mounted directly on the main app (outside /challenges/expert-bulk-reset)
 * because a real internal tool would never live under the public challenge
 * path. Deliberately vulnerable: "internal" is decided by a client-supplied
 * header instead of network origin, mTLS, or any server-side authentication.
 */
function mountExtra(app) {
  app.post(INTERNAL_RECOVERY_PATH, express.json(), (req, res) => {
    if (req.headers["x-internal-request"] !== "true") {
      return res.status(403).json({ error: "forbidden_external_origin" });
    }
    const { email, newPassword } = req.body || {};
    const user = getUserByEmail(String(email || "").trim().toLowerCase());
    if (!user || !newPassword) return res.status(400).json({ error: "invalid_request" });
    setUserPassword(user.id, newPassword);
    if (user.email === TARGET_EMAIL) {
      markCompleted(ID, "security-officer@meridian.lab reset via the internal tool from an external request.");
    }
    res.json({ ok: true });
  });
}

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}

function reset() {
  resetUserPasswordByEmail(TARGET_EMAIL);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset, mountExtra };
