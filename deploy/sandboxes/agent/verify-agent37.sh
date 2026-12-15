#!/usr/bin/env bash
set -euo pipefail

# Backward-compatible wrapper for the base `agent` sandbox template.
# Prefer ./deploy/sandboxes/verify.sh --template <id> directly.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "${SCRIPT_DIR}/../verify.sh" --template agent "$@"
