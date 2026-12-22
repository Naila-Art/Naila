#!/usr/bin/env bash
# Shared idempotent cloud setup for Naila
# Works with Antigravity Remote Agents, Grok Build Cloud, GitHub Codespaces, Codex Cloud, and Claude Cloud.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

log() { printf "[naila-cloud-setup] %s\n" "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }
run_as_root() {
  if [ "$(id -u)" -eq 0 ]; then "$@"; elif have sudo && sudo -n true >/dev/null 2>&1; then sudo "$@"; else return 1; fi
}

if [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  # shellcheck source=/dev/null
  . "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
  nvm use 22 >/dev/null 2>&1 || nvm install 22 >/dev/null 2>&1 || true
fi
log "Node: $(node -v 2>/dev/null || echo missing)"

if [ -f package-lock.json ]; then
  log "Installing root npm dependencies..."
  npm ci || npm install
elif [ -f package.json ]; then
  log "Installing root npm dependencies..."
  npm install
fi

log "Cloud setup complete."
