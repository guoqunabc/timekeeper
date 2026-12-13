#!/usr/bin/env bash
# Run from any directory. Set RUN_BROWSER=1 to include browser integration tests.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" == --release ]]; then
  node tests/assets.js --write
  RUN_BROWSER=1
fi
node tests/assets.js
node --test tests/*.test.js
if [[ "${RUN_BROWSER:-0}" == 1 ]]; then
  node tests/browser.js
  node tests/interactions.js
  node tests/cache.js
fi
