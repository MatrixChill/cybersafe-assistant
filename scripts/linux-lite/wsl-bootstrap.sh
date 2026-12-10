set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/wsl-paths.sh" || exit 1
SRC="$(cybersafe_wsl_repo)" || exit 1
export PATH="$HOME/.local/node/bin:$PATH"

if [ ! -x "$HOME/.local/node/bin/node" ]; then
  mkdir -p "$HOME/.local"
  cd "$HOME/.local"
  FILE=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/ | grep -oE 'node-v[0-9.]+-linux-x64\.tar\.xz' | head -1)
  [ -n "$FILE" ] || { echo "ERRO: nome de ficheiro nao encontrado"; exit 1; }
  echo "getting $FILE"
  curl -fsSLO "https://nodejs.org/dist/latest-v22.x/$FILE"
  tar -xf "$FILE"
  ln -sfn "$HOME/.local/${FILE%.tar.xz}" "$HOME/.local/node"
fi
echo "node=$(node -v)"
echo "npm=$(npm -v)"

DST="$HOME/cybersafe-linux-lite"
if [ ! -e "$DST" ]; then
  git -c safe.directory="$SRC" clone -- "$SRC" "$DST"
else
  cybersafe_wsl_repo "$DST" >/dev/null || exit 1
  if [ ! -d "$DST/.git" ] && [ ! -f "$DST/.git" ]; then
    printf '%s\n' 'A pasta local do Linux Lite já existe e não é um checkout Git.' >&2
    exit 1
  fi
fi
echo "branch=$(git -C "$DST" rev-parse --abbrev-ref HEAD)"
echo "head=$(git -C "$DST" log --oneline -1)"
