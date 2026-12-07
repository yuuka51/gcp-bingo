#!/usr/bin/env bash
set -euo pipefail

VERSION="8.30.1"
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
INSTALL_DIR="${GITLEAKS_INSTALL_DIR:-$ROOT/.cache/gitleaks/$VERSION}"
BINARY="$INSTALL_DIR/gitleaks"

if [[ -x "$BINARY" ]]; then
  printf '%s\n' "$BINARY"
  exit 0
fi

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) archive="gitleaks_${VERSION}_darwin_arm64.tar.gz"; checksum="b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5" ;;
  Darwin-x86_64) archive="gitleaks_${VERSION}_darwin_x64.tar.gz"; checksum="dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709" ;;
  Linux-aarch64|Linux-arm64) archive="gitleaks_${VERSION}_linux_arm64.tar.gz"; checksum="e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080" ;;
  Linux-x86_64) archive="gitleaks_${VERSION}_linux_x64.tar.gz"; checksum="551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb" ;;
  *) echo "Unsupported platform: $(uname -s) $(uname -m)" >&2; exit 1 ;;
esac

mkdir -p "$INSTALL_DIR"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
url="https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/${archive}"
curl --fail --location --silent --show-error "$url" --output "$tmp/$archive"
printf '%s  %s\n' "$checksum" "$tmp/$archive" | shasum -a 256 --check --status

tar -xzf "$tmp/$archive" -C "$INSTALL_DIR" gitleaks
chmod 0755 "$BINARY"
printf '%s\n' "$BINARY"
