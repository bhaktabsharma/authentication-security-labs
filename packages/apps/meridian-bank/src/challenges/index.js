import accEnum from "./acc-enum.js";
import weakBrute from "./weak-brute.js";
import resetPredictable from "./reset-predictable.js";
import inconsistentAuth from "./inconsistent-auth.js";
import pwchangeIdor from "./pwchange-idor.js";
import resetStepSkip from "./reset-step-skip.js";
import expertChain01 from "./expert-chain-01.js";
import expertBulkReset from "./expert-bulk-reset.js";

// Each module must export { id, router, status(), reset(), mountExtra?(app) }.
// `router` is mounted at the challenge's catalog startPath; `mountExtra`, if
// present, is given the raw app to register routes outside that path (used
// by challenges that model a separate internal tool).
const startPaths = {
  [accEnum.id]: "/challenges/acc-enum",
  [weakBrute.id]: "/challenges/weak-brute",
  [resetPredictable.id]: "/challenges/reset-predictable",
  [inconsistentAuth.id]: "/challenges/inconsistent-auth",
  [pwchangeIdor.id]: "/challenges/pwchange-idor",
  [resetStepSkip.id]: "/challenges/reset-step-skip",
  [expertChain01.id]: "/challenges/expert-chain-01",
  [expertBulkReset.id]: "/challenges/expert-bulk-reset",
};

export const challengeModules = [
  accEnum,
  weakBrute,
  resetPredictable,
  inconsistentAuth,
  pwchangeIdor,
  resetStepSkip,
  expertChain01,
  expertBulkReset,
];

export function startPathFor(id) {
  return startPaths[id];
}
