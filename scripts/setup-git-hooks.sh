#!/usr/bin/env bash
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"
git -C "$ROOT" config core.hooksPath .githooks
chmod 0755 "$ROOT/.githooks/pre-commit" "$ROOT/.githooks/pre-push"
echo "Git hooks enabled from .githooks"
