#!/bin/sh
# Метка образа: хэш исходников сервера в текущем коммите.
#   sh server/image-tag.sh onoyo
# Ею пользуются и сборка (.github/workflows/server-images.yml), и VPS (update.sh): считать её нужно одинаково.
set -eu
cd "$(dirname "$0")"
own=$(git rev-parse "HEAD:./$1")
if git show "HEAD:./$1/Cargo.toml" 2>/dev/null | grep -q '"\.\./shared"'; then
  # Образ зависит и от общей части
  printf '%s %s' "$own" "$(git rev-parse HEAD:./shared)" | git hash-object --stdin
else
  echo "$own"
fi
