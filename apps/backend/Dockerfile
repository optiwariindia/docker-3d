# ==============================================================================
# Docker Universe Backend - Multi-stage Production Build (Node.js 24)
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/backend/package.json ./apps/backend/

RUN npm install -w @docker-universe/shared -w @docker-universe/backend --include-workspace-root

COPY packages/shared ./packages/shared
COPY apps/backend ./apps/backend

RUN npm run build -w @docker-universe/shared && npm run build -w @docker-universe/backend

FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Install wget for container healthcheck
RUN apk add --no-cache wget

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/backend/package.json ./apps/backend/

RUN npm install --omit=dev -w @docker-universe/shared -w @docker-universe/backend --include-workspace-root && npm cache clean --force

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

# Note: If mounting /var/run/docker.sock directly, align group GID or use docker-socket-proxy.
USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["node", "apps/backend/dist/server.js"]
