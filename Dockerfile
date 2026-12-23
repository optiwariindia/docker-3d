# ==============================================================================
# Docker Universe - Combined Single-Image Build (Backend + Merged Frontend)
# Database (MongoDB) is intentionally kept external via MONGODB_URI.
# ==============================================================================

FROM node:24-alpine AS builder

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/

RUN npm install --workspaces --include-workspace-root

# Copy source code
COPY packages/shared ./packages/shared
COPY apps/backend ./apps/backend
COPY apps/frontend ./apps/frontend

# Keep empty by default so frontend calls same-origin /api/v1 and /api/v1/stream
ARG VITE_API_URL=
ARG VITE_WS_URL=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_WS_URL=${VITE_WS_URL}

RUN npm run build -w @docker-universe/shared \
  && npm run build -w @docker-universe/backend \
  && npm run build -w @docker-universe/frontend

# ==============================================================================
# Production Runtime Image
# ==============================================================================
FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

RUN apk add --no-cache wget

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/backend/package.json ./apps/backend/

# Install only runtime dependencies needed by backend + shared
RUN npm install --omit=dev -w @docker-universe/shared -w @docker-universe/backend --include-workspace-root \
  && npm cache clean --force

# Copy compiled shared & backend code
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

# Merge built frontend assets into backend's public directory
COPY --from=builder /app/apps/frontend/dist ./apps/backend/public

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/api/v1/health" || exit 1

CMD ["node", "apps/backend/dist/server.js"]
