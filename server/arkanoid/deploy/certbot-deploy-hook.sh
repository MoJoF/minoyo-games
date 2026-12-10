#!/bin/sh
# /etc/letsencrypt/renewal-hooks/deploy/arkanoid-server.sh
# certbot запускает это после продления сертификата: сервер перезапускается
# и получает свежую копию сертификата.
systemctl restart arkanoid-server
