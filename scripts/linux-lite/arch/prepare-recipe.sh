#!/usr/bin/env bash
set -euo pipefail
edition=arch-shared
if [[ ${1:-} == --nigor ]]; then
  edition=nigor
  shift
fi
lab_release=0
if [[ ${1:-} == --lab ]]; then
  if [[ ! ${2:-} =~ ^[1-9][0-9]*$ ]]; then
    echo "Indica uma revisão numérica positiva para o pacote de laboratório." >&2
    exit 2
  fi
  lab_release=$2
  shift 2
fi
if [[ $# != 1 || $1 == -* ]]; then
  echo "Uso: bash scripts/linux-lite/arch/prepare-recipe.sh [--nigor] [--lab revisão] <novo-diretorio>" >&2
  exit 2
fi

root=$(git rev-parse --show-toplevel)
commit=$(git -C "$root" rev-parse HEAD)
version=$(git -C "$root" show "$commit:product-version.json" | node -p 'JSON.parse(require("fs").readFileSync(0)).version')
pkgver=$version
if [[ $lab_release != 0 ]]; then
  if [[ ! "$version" =~ ^([0-9]+\.[0-9]+\.[0-9]+)-rc\.([1-9][0-9]*)$ ]]; then
    echo "Uma receita de laboratório requer uma candidata canónica X.Y.Z-rc.N." >&2
    exit 1
  fi
  pkgver="${BASH_REMATCH[1]}rc${BASH_REMATCH[2]}"
elif [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "A receita Arch requer uma versão canónica estável." >&2
  exit 1
fi

mkdir -- "$1"
git -C "$root" archive --prefix=cybersafe/ --format=tar.gz "$commit" > "$1/cybersafe-source.tar.gz"
read -r hash _ < <(sha256sum < "$1/cybersafe-source.tar.gz")
git -C "$root" show "$commit:scripts/linux-lite/arch/PKGBUILD.in" |
  sed -e "s/@VERSION@/$pkgver/g" -e "s/@SHA256@/$hash/g" -e "s/@EDITION@/$edition/g" \
      -e "s/@LAB_RELEASE@/$lab_release/g" > "$1/PKGBUILD"
printf 'commit=%s\nversion=%s\nedition=%s\nsource_sha256=%s\n' "$commit" "$version" "$edition" "$hash" > "$1/SOURCE-IDENTITY"
if [[ $lab_release != 0 ]]; then
  printf 'distribution=local-lab\npackage_version=%s-%s\n' "$pkgver" "$lab_release" >> "$1/SOURCE-IDENTITY"
fi
