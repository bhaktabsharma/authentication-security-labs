#!/usr/bin/env bash
# Resets every challenge back to its seeded starting state via lab-api.
# Usage: scripts/reset-all.sh [lab-api-url]
set -euo pipefail

LAB_API_URL="${1:-http://localhost:4000}"

echo "Resetting all challenges via ${LAB_API_URL} ..."
curl -sf -X POST "${LAB_API_URL}/api/reset-all" | tee /dev/stderr | grep -q '"outcomes"' \
  && echo -e "\nDone." \
  || { echo "Reset request failed — is lab-api running at ${LAB_API_URL}?"; exit 1; }
