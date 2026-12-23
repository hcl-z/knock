#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../app"
mkdir -p ../.ui-audit/walkthrough
nsh test UiWalkthrough.test.tsx --target macos "$@"
