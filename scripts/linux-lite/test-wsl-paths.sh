#!/usr/bin/env bash
set -euo pipefail

test_dir=$(mktemp -d)
trap 'rm -rf -- "$test_dir"' EXIT

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
repo_dir=$(cd -- "$script_dir/../.." && pwd -P)
source "$script_dir/wsl-paths.sh"

export USER="linux-test"
export CYBERSAFE_WIN_USER="unrelated-windows-account"
unset CYBERSAFE_WSL_REPO CYBERSAFE_WSL_ARTIFACTS_DIR
[[ "$(cd / && cybersafe_wsl_repo)" == "$repo_dir" ]]
printf '%s\n' 'ok 1 - checkout resolution ignores names and working directory'

configured="$test_dir/Conta de Utilização/Projeto"
mkdir -p "$configured/packages/service"
printf '{"name":"cybersafe-assistant"}\n' > "$configured/package.json"
export CYBERSAFE_WSL_REPO="$configured"
[[ "$(cybersafe_wsl_repo)" == "$configured" ]]
[[ "$(cybersafe_wsl_artifacts_dir)" == "$configured/output/linux-lite" ]]
printf '%s\n' 'ok 2 - explicit checkout with spaces, accents and different account'

[[ "$(cybersafe_wsl_repo "$repo_dir")" == "$repo_dir" ]]
printf '%s\n' 'ok 3 - explicit caller argument has priority'

export CYBERSAFE_WSL_ARTIFACTS_DIR="$test_dir/Relatórios de ensaio"
[[ "$(cybersafe_wsl_artifacts_dir)" == "$CYBERSAFE_WSL_ARTIFACTS_DIR" ]]
[[ ! -e "$CYBERSAFE_WSL_ARTIFACTS_DIR" ]]
printf '%s\n' 'ok 4 - absolute artifact destination is resolved without writing'

if cybersafe_wsl_repo 'relative/path' >/dev/null 2>&1 || cybersafe_wsl_repo "$test_dir" >/dev/null 2>&1; then
  exit 1
fi
export CYBERSAFE_WSL_ARTIFACTS_DIR='relative/output'
if cybersafe_wsl_artifacts_dir >/dev/null 2>&1; then exit 1; fi
printf '%s\n' 'ok 5 - invalid and relative paths are refused'

mkdir "$test_dir/detached"
cp "$script_dir/wsl-paths.sh" "$test_dir/detached/wsl-paths.sh"
(
  unset CYBERSAFE_WSL_REPO
  source "$test_dir/detached/wsl-paths.sh"
  if cybersafe_wsl_repo >/dev/null 2>&1; then exit 1; fi
  [[ "$(CYBERSAFE_WSL_REPO="$configured" cybersafe_wsl_repo)" == "$configured" ]]
)
printf '%s\n' 'ok 6 - detached helper requires an explicit checkout'

cp "$script_dir/wsl-bootstrap.sh" "$test_dir/detached/wsl-bootstrap.sh"
empty_home="$test_dir/Conta Teste"
invalid_repo="$test_dir/checkout em falta"
if HOME="$empty_home" CYBERSAFE_WSL_REPO="$invalid_repo" bash "$test_dir/detached/wsl-bootstrap.sh" >/dev/null 2>&1 ||
  [[ -e "$empty_home" ]]; then
  exit 1
fi
printf '%s\n' 'ok 7 - bootstrap rejects an invalid checkout before creating the Node home'
