import mfaGateMissing from "./mfa-gate-missing.js";
import mfaBrute from "./mfa-brute.js";
import recoveryReuse from "./recovery-reuse.js";
import recoveryNoReauth from "./recovery-no-reauth.js";
import insecureFallback from "./insecure-fallback.js";
import trustedDeviceSkip from "./trusted-device-skip.js";
import mfaReplayRace from "./mfa-replay-race.js";
import recoveryIdor from "./recovery-idor.js";

const startPaths = {
  [mfaGateMissing.id]: "/challenges/mfa-gate-missing",
  [mfaBrute.id]: "/challenges/mfa-brute",
  [recoveryReuse.id]: "/challenges/recovery-reuse",
  [recoveryNoReauth.id]: "/challenges/recovery-no-reauth",
  [insecureFallback.id]: "/challenges/insecure-fallback",
  [trustedDeviceSkip.id]: "/challenges/trusted-device-skip",
  [mfaReplayRace.id]: "/challenges/mfa-replay-race",
  [recoveryIdor.id]: "/challenges/recovery-idor",
};

export const challengeModules = [
  mfaGateMissing,
  mfaBrute,
  recoveryReuse,
  recoveryNoReauth,
  insecureFallback,
  trustedDeviceSkip,
  mfaReplayRace,
  recoveryIdor,
];

export function startPathFor(id) {
  return startPaths[id];
}
