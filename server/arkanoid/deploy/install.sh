#!/bin/sh
# Сборка и установка сервера на Linux (Ubuntu/Debian).
# Запускать из папки server/arkanoid от обычного пользователя (sudo спросит пароль сам):
#   sh deploy/install.sh
set -e
cd "$(dirname "$0")/.."
SUDO=""
[ "$(id -u)" -ne 0 ] && SUDO="sudo"

if ! command -v cargo >/dev/null 2>&1; then
  echo "Нужен Rust:"
  echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
  echo "  . \$HOME/.cargo/env"
  exit 1
fi
command -v cc >/dev/null 2>&1 || { echo "Нужен компилятор C: sudo apt install -y build-essential"; exit 1; }

cargo build --release

$SUDO install -d /opt/arkanoid-server
$SUDO install -m 755 target/release/arkanoid-server /opt/arkanoid-server/arkanoid-server
$SUDO install -m 644 deploy/arkanoid-server.service /etc/systemd/system/arkanoid-server.service
if [ -d /etc/letsencrypt/renewal-hooks/deploy ]; then
  $SUDO install -m 755 deploy/certbot-deploy-hook.sh /etc/letsencrypt/renewal-hooks/deploy/arkanoid-server.sh
fi
$SUDO systemctl daemon-reload
$SUDO systemctl enable arkanoid-server
$SUDO systemctl restart arkanoid-server
sleep 1
$SUDO systemctl --no-pager status arkanoid-server | head -n 12
