#!/usr/bin/env bash

# Resolução pelo checkout do script. Um script copiado para fora da árvore
# exige a localização explícita do checkout em sintaxe Linux/WSL.
cybersafe_wsl_repo() {
  local candidate="${1:-${CYBERSAFE_WSL_REPO:-}}" resolved
  if [[ -z "$candidate" ]]; then
    candidate=$(cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P) || return 1
  fi
  if [[ "$candidate" == /* && "$candidate" != *$'\n'* && "$candidate" != *$'\r'* ]] &&
    resolved=$(cd -P -- "$candidate" 2>/dev/null && pwd -P) &&
    [[ -d "$resolved/packages/service" && -f "$resolved/package.json" ]] &&
    grep -Eq '"name"[[:space:]]*:[[:space:]]*"cybersafe-assistant"' "$resolved/package.json"; then
    printf '%s\n' "$resolved"
  else
    printf '%s\n' 'Checkout CyberSafe indisponível. Define CYBERSAFE_WSL_REPO como caminho absoluto Linux/WSL.' >&2
    return 1
  fi
}

cybersafe_wsl_artifacts_dir() {
  local destination="${CYBERSAFE_WSL_ARTIFACTS_DIR:-}" repo
  if [[ -z "$destination" ]]; then
    repo=$(cybersafe_wsl_repo) || return 1
    destination="$repo/output/linux-lite"
  fi
  if [[ "$destination" != /* || "$destination" == *$'\n'* || "$destination" == *$'\r'* ]]; then
    printf '%s\n' 'Define CYBERSAFE_WSL_ARTIFACTS_DIR como caminho absoluto Linux/WSL.' >&2
    return 1
  fi
  printf '%s\n' "$destination"
}
