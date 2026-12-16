#!/bin/sh
# 컨테이너가 시작할 때 쓸 서버 설정을 고른다.
# - DOMAIN이 없음: HTTP로 화면을 연다 (로컬 확인용)
# - DOMAIN만 있음: 인증서 발급 확인 주소만 연다. 로그인 쿠키가 HTTPS 전용이므로 HTTP로 화면을 열지 않는다.
# - DOMAIN과 인증서가 있음: HTTPS로 화면을 열고 HTTP는 HTTPS로 보낸다.
set -eu

servers=/etc/nginx/servers
conf=/etc/nginx/conf.d
rm -f "$conf/default.conf" "$conf/redirect.conf" "$conf/https.conf"

if [ -z "${DOMAIN:-}" ]; then
    cp "$servers/http.conf" "$conf/default.conf"
    echo "select-server: DOMAIN이 없어 HTTP로만 엽니다."
    exit 0
fi

envsubst '${DOMAIN}' < "$servers/redirect.conf.template" > "$conf/redirect.conf"
if [ -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
    envsubst '${DOMAIN}' < "$servers/https.conf.template" > "$conf/https.conf"
    echo "select-server: $DOMAIN 을 HTTPS로 엽니다."
else
    echo "select-server: $DOMAIN 인증서가 없습니다. 발급하면 1분 안에 HTTPS로 엽니다."
fi

/usr/local/bin/watch-certificate &
