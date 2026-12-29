#!/bin/sh
# Real-browser proof of the verified loader, run by scripts/check.sh.
set -eu

cd "$(dirname "$0")/../packages/react-federation-core"

# CI runners also need the system libraries of the browser.
if [ "${CI:-}" = true ] && [ "$(uname -s)" = Linux ]; then
  yarn playwright install --with-deps chromium
else
  yarn playwright install chromium
fi
yarn run test:browser
