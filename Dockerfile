# 빌드 결과는 CPU 종류와 무관한 정적 파일이므로 빌드는 항상 실행 중인 컴퓨터의 플랫폼에서 한다.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY nginx/proxy.conf /etc/nginx/conf.d/00-proxy.conf
COPY nginx/app.conf nginx/acme.conf /etc/nginx/snippets/
COPY nginx/http.conf nginx/redirect.conf.template nginx/https.conf.template /etc/nginx/servers/
COPY --chmod=755 nginx/select-server.sh /docker-entrypoint.d/40-select-server.sh
COPY --chmod=755 nginx/watch-certificate.sh /usr/local/bin/watch-certificate
COPY --from=build /workspace/dist /usr/share/nginx/html
EXPOSE 80 443
