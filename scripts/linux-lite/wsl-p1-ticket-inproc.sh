set -u
export PATH="$HOME/.local/node/bin:$PATH"
REPO="${REPO:-$HOME/cybersafe-linux-lite}"
source "$(dirname -- "${BASH_SOURCE[0]}")/wsl-paths.sh" || exit 1
SRCDIR="$(cybersafe_wsl_repo)" || exit 1

sleep 900 & A=$!
sleep 901 & B=$!
echo "benign_alvo=$A benign_irmao=$B"

cp "$SRCDIR/scripts/linux-lite/wsl-p1-ticket-inproc.mjs" "$REPO/packages/service/cs-ticket-inproc.mjs"
node "$REPO/packages/service/cs-ticket-inproc.mjs" "$A" "$B"
echo "inproc_exit=$?"
rm -f "$REPO/packages/service/cs-ticket-inproc.mjs"
kill $A $B 2>/dev/null
