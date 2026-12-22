#!/usr/bin/env bash
# Run the pl4m-links skill end to end against a LOCAL pl4m-app stack on a leased
# isolated slot. Mirrors pl4m-app origin/main `scripts/e2e-affected.sh`: slot env
# from `scripts/ci-isolation.sh`, a noclobber lease, reclaim, workdir, an EXIT
# trap that downs ONLY this slot, then `e2e/run.sh` with ONE spec.
#
# Never slot 0/1 (CI runners). Check `/tmp/pl4m-ci-<n>.lease` and `docker ps`
# first; never touches the shared dev stack on :54322.
#
#   git -C ~/Workspace/repos/pl4m-app fetch origin
#   git -C ~/Workspace/repos/pl4m-app worktree add --detach ~/Workspace/repos/pl4m-app/.worktrees/pl4m-plugin-verify origin/main
#   (cd that worktree: corepack pnpm@9.15.9 install --frozen-lockfile; make runtime; (cd services/api && uv sync))
#   PL4M_PLUGIN_DIR=<this repo> VERIFY_OUT=<dir> tools/local-stack/drive-slot.sh 7
#   git -C ~/Workspace/repos/pl4m-app worktree remove --force .worktrees/pl4m-plugin-verify
set -euo pipefail
SLOT="${1:-7}"
case "$SLOT" in 2|3|4|5|6|7|8) ;; *) echo "use a slot in 2-8, got $SLOT" >&2; exit 64 ;; esac
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="${PL4M_VERIFY_WORKTREE:-$HOME/Workspace/repos/pl4m-app/.worktrees/pl4m-plugin-verify}"
: "${PL4M_PLUGIN_DIR:?set PL4M_PLUGIN_DIR to the pl4m-plugin checkout}"
: "${VERIFY_OUT:?set VERIFY_OUT to an output directory}"
export PL4M_PLUGIN_DIR VERIFY_OUT
cd "$REPO"
cp "$HERE/zz-pl4m-plugin-verify.spec.ts" e2e/tests/
export PL4M_CI_SLOT="$SLOT"
while IFS= read -r kv; do export "${kv?}"; done < <(./scripts/ci-isolation.sh env)
LEASE="/tmp/${PL4M_CI_SUPABASE_PROJECT_ID}.lease"
if [ -f "$LEASE" ]; then
  holder="$(cat "$LEASE" 2>/dev/null || true)"
  if [ -n "$holder" ] && ps -p "$holder" >/dev/null 2>&1; then echo "slot $SLOT held by pid $holder" >&2; exit 75; fi
  rm -f "$LEASE" # a dead holder's lease: reclaim, as e2e-affected.sh does
fi
( set -o noclobber; echo "$$" >"$LEASE" )
echo "lease $LEASE -> $(cat "$LEASE") (project $PL4M_CI_SUPABASE_PROJECT_ID)"
cleanup() {
  echo "== teardown: slot $SLOT only =="
  ./scripts/ci-isolation.sh down || true
  rm -f "$LEASE" e2e/tests/zz-pl4m-plugin-verify.spec.ts
}
trap cleanup EXIT
./scripts/ci-isolation.sh reclaim
./scripts/ci-isolation.sh workdir
npx --yes "supabase@$(cat .supabase-version)" start \
  --workdir "$PL4M_CI_WORKDIR" \
  -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
./e2e/run.sh tests/zz-pl4m-plugin-verify.spec.ts
