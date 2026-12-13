#!/usr/bin/env bash
# Run from any directory. Set RUN_BROWSER=1 to include browser integration tests.
set -euo pipefail
cd "$(dirname "$0")/.."
node --test tests/*.test.js
if [[ "${RUN_BROWSER:-0}" == 1 ]]; then
  node tests/browser.js
  node tests/interactions.js
fi
