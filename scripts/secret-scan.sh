#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
MODE="${1:---all}"
TARGET="${2:-$ROOT}"
GITLEAKS="${GITLEAKS_BIN:-$($ROOT/scripts/install-gitleaks.sh)}"
CONFIG="$ROOT/.gitleaks.toml"

forbidden='(^|/)(firebase-config\.js|\.firebaserc|application_default_credentials\.json|[^/]*service-account[^/]*\.json|[^/]*\.(pem|key)|\.env(\..*)?)$'

case "$MODE" in
  --staged)
    files="$(git -C "$ROOT" diff --cached --name-only --diff-filter=ACMR || true)"
    if printf '%s\n' "$files" | grep -E "$forbidden" >/dev/null; then
      echo "Secret scan failed: a forbidden file is staged." >&2
      printf '%s\n' "$files" | grep -E "$forbidden" | sed 's#^#  - #' >&2
      exit 1
    fi
    "$GITLEAKS" git "$ROOT" --staged --redact --config "$CONFIG"
    ;;
  --range)
    range="${2:?usage: secret-scan.sh --range <git-range>}"
    "$GITLEAKS" git "$ROOT" --log-opts="$range" --redact --config "$CONFIG"
    ;;
  --directory)
    target="${2:?usage: secret-scan.sh --directory <path>}"
    if find "$target" -type f | sed "s#^$target/##" | grep -E "$forbidden" >/dev/null; then
      echo "Secret scan failed: a forbidden file exists in the target." >&2
      exit 1
    fi
    "$GITLEAKS" dir "$target" --redact --config "$CONFIG"
    ;;
  --all)
    tracked="$(git -C "$ROOT" ls-files)"
    if printf '%s\n' "$tracked" | grep -E "$forbidden" >/dev/null; then
      echo "Secret scan failed: a forbidden file is tracked." >&2
      printf '%s\n' "$tracked" | grep -E "$forbidden" | sed 's#^#  - #' >&2
      exit 1
    fi
    "$GITLEAKS" git "$ROOT" --redact --config "$CONFIG"
    ;;
  *)
    echo "usage: secret-scan.sh [--all|--staged|--range <range>|--directory <path>]" >&2
    exit 2
    ;;
esac
