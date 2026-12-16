#!/bin/sh
# 인증서가 처음 발급되거나 갱신되면 컨테이너를 다시 시작하지 않고 Nginx에 반영한다.
# select-server.sh가 DOMAIN이 있을 때 뒤에서 실행한다.
set -u

cert="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
applied="$(cksum "$cert" 2>/dev/null)"

while sleep 60; do
    current="$(cksum "$cert" 2>/dev/null)"
    if [ -z "$current" ] || [ "$current" = "$applied" ]; then
        continue
    fi
    envsubst '${DOMAIN}' < /etc/nginx/servers/https.conf.template > /etc/nginx/conf.d/https.conf
    # 설정이 잘못됐으면 지금 설정으로 계속 열어 두고 1분 뒤 다시 시도한다.
    if nginx -t -q && nginx -s reload; then
        applied="$current"
        echo "watch-certificate: $DOMAIN 의 새 인증서를 반영했습니다."
    fi
done
