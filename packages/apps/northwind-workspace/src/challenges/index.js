import sessionFixation from "./session-fixation.js";
import logoutFlaw from "./logout-flaw.js";
import noExpiry from "./no-expiry.js";
import signoutOthers from "./signout-others.js";
import staleRole from "./stale-role.js";
import dualCookieLogout from "./dual-cookie-logout.js";
import renewRace from "./renew-race.js";
import quotaBypass from "./quota-bypass.js";

const startPaths = {
  [sessionFixation.id]: "/challenges/session-fixation",
  [logoutFlaw.id]: "/challenges/logout-flaw",
  [noExpiry.id]: "/challenges/no-expiry",
  [signoutOthers.id]: "/challenges/signout-others",
  [staleRole.id]: "/challenges/stale-role",
  [dualCookieLogout.id]: "/challenges/dual-cookie-logout",
  [renewRace.id]: "/challenges/renew-race",
  [quotaBypass.id]: "/challenges/quota-bypass",
};

export const challengeModules = [
  sessionFixation,
  logoutFlaw,
  noExpiry,
  signoutOthers,
  staleRole,
  dualCookieLogout,
  renewRace,
  quotaBypass,
];

export function startPathFor(id) {
  return startPaths[id];
}
