# ==============================================================================
# Docker Universe Frontend - Multi-stage Production Build (Node.js 24 + Nginx)
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/frontend/package.json ./apps/frontend/

RUN npm install -w @docker-universe/shared -w @docker-universe/frontend --include-workspace-root

COPY packages/shared ./packages/shared
COPY apps/frontend ./apps/frontend

ARG VITE_API_URL=
ARG VITE_WS_URL=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_WS_URL=${VITE_WS_URL}

RUN npm run build -w @docker-universe/shared && npm run build -w @docker-universe/frontend

FROM nginx:1.27-alpine AS runner

COPY infrastructure/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/nginx-health || exit 1

CMD ["nginx", "-g", "daemon off;"]
