#!/usr/bin/env bash
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

printf '{"type":"service_%s","project_id":"not-a-real-project"}\n' "account" >"$tmp/fixture.txt"

if "$ROOT/scripts/secret-scan.sh" --directory "$tmp" >/dev/null 2>&1; then
  echo "Expected the generated dummy secret to be rejected" >&2
  exit 1
fi

echo "Secret scan self-test passed"
