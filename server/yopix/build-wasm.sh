#!/bin/sh
# Собирает ядро для браузера: sh server/yopix/build-wasm.sh [куда]
# Без аргумента пишет yopix/core.wasm. Запускать после любой правки core/ или wasm/ и коммитить результат:
# CI собирает файл заново и сравнивает.
set -eu
cd "$(dirname "$0")"
out=${1:-../../yopix/core.wasm}
cargo=${CARGO_HOME:-$HOME/.cargo}
# Пути этой машины не должны попасть в файл, иначе у каждого он будет свой.
RUSTFLAGS="--remap-path-prefix=$cargo=/cargo --remap-path-prefix=$PWD=/yopix" \
  cargo build --locked --profile wasm --target wasm32-unknown-unknown -p yopix-wasm
cp target/wasm32-unknown-unknown/wasm/yopix_wasm.wasm "$out"
echo "$out: $(wc -c < "$out") байт"
