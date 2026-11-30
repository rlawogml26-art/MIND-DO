# API 서버 컨테이너 (ECS Fargate, ARM64). 빌드 단계와 실행 단계를 나눠 실행 이미지에는 실행에 필요한 것만 둔다.
# 베이스 이미지는 Docker Hub 익명 받기 제한을 피하려고 ECR Public 미러를 쓴다.

FROM public.ecr.aws/docker/library/node:24-bookworm-slim AS base
# Prisma는 generate·migrate 때 OpenSSL 버전을 보고 schema-engine 바이너리를 고른다.
# slim 이미지에는 OpenSSL이 없어 잘못 고를 수 있으므로 먼저 설치한다 (npm ci보다 앞에 있어야 한다).
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc tsconfig.base.json ./
COPY backend/package.json backend/
COPY shared/package.json shared/
# 루트 devDependencies(typescript)가 빌드에 필요해서 루트도 함께 설치한다
RUN npm ci --workspace backend --workspace shared --include-workspace-root
COPY shared shared
COPY backend backend
RUN npm run build -w shared \
  && cd backend && npx --no prisma generate && npm run build

FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    DB_SSL_CA_PATH=/app/certs/rds-ca.pem
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY backend/package.json backend/
COPY shared/package.json shared/
# bcrypt·sharp·Prisma schema-engine은 CPU별 바이너리라, 실행 이미지와 같은 CPU에서 설치한다
RUN npm ci --omit=dev --workspace backend && npm cache clean --force
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/backend/dist backend/dist
COPY backend/prisma backend/prisma
COPY backend/prisma.config.ts backend/
COPY deploy/certs/rds-global-bundle.pem certs/rds-ca.pem

# 마이그레이션 전용 명령. ECS 일회성 작업이 같은 이미지로 서버 갱신 전에 실행한다 (command를 ["/app/migrate.sh"]로 덮어씀).
# prisma migrate는 DB_SSL_CA_PATH를 읽지 않아 URL 파라미터로 인증서 검증 TLS를 켠다. 완성된 URL은 출력하지 않는다.
COPY <<'SH' /app/migrate.sh
#!/bin/sh
set -eu
if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is not set" >&2
  exit 1
fi
case "$DATABASE_URL" in
  *\?*) sep='&' ;;
  *) sep='?' ;;
esac
cd /app/backend
DATABASE_URL="${DATABASE_URL}${sep}sslcert=${DB_SSL_CA_PATH}&sslaccept=strict" exec npm run migrate:deploy
SH
RUN chmod 755 /app/migrate.sh

USER node
WORKDIR /app/backend
EXPOSE 3000
# npm을 거치지 않고 node를 직접 실행해 ECS의 종료 신호가 서버에 바로 전달되게 한다.
# 서버 코드에 종료 처리가 없어 PID 1인 node는 SIGTERM을 무시하므로, 작업 정의에서 initProcessEnabled를 켠다.
CMD ["node", "dist/server.js"]
