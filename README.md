# Docker Universe — 3D Docker Infrastructure Dashboard

**Docker Universe** is a full-stack Docker infrastructure monitoring and management platform featuring an interactive 3D WebGL topology visualizer, automatic Docker Compose stack discovery, real-time container & host telemetry via Socket.IO, live log streaming, MongoDB metric aggregation, and hardened RBAC/CSRF security.

## Project Structure

```text
docker-universe/
├── apps/
│   ├── frontend/           # React + Vite + Tailwind + Three.js / R3F + Recharts + TanStack Query
│   └── backend/            # Node.js 24 + Express + TypeScript + Dockerode + Socket.IO + Mongoose
├── packages/
│   └── shared/             # Shared TypeScript types, Zod schemas, secret masking & formatters
├── infrastructure/
│   └── docker/             # Nginx reverse proxy & SPA configuration
├── docs/                   # Architecture, Security, Deployment, and API documentation
├── docker-compose.yml      # Production Compose stack (MongoDB, optional Socket Proxy, Backend, Frontend)
├── .env.example
├── eslint.config.mjs
├── package.json
└── tsconfig.base.json
```

## Quick Start (Local Development)

1. Install dependencies from the monorepo root (Node.js 24+ required):
   ```bash
   npm install
   ```
2. Copy environment configuration:
   ```bash
   cp .env.example .env
   ```
3. Start MongoDB (or use Docker):
   ```bash
   docker compose up -d mongodb
   ```
4. Build the shared workspace package and run development servers:
   ```bash
   npm run build -w @docker-universe/shared
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000/api/v1/health`
   - Default bootstrap credentials (from `.env.example`): `admin` / `ChangeMeNow!123` (change immediately!).

   > To develop the UI on a machine without Docker Engine access, set `DOCKER_ADAPTER=mock` in `.env` to use the clearly separated `MockDockerAdapter`.

## Production Deployment (Docker Compose)

```bash
cp .env.example .env
# Edit .env and set a strong JWT_SECRET and INITIAL_ADMIN_PASSWORD
docker compose up -d --build
```

For Nginx Proxy Manager setup and read-only `docker-socket-proxy` hardening, see [docs/deployment.md](docs/deployment.md) and [docs/security.md](docs/security.md).

## Quality Checks & Tests

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Acceptance Criteria Checklist

- [x] Connects to real Docker Engine via `dockerode` (Unix socket, proxy, or TLS TCP) + isolated `MockDockerAdapter` for dev/CI
- [x] Automatically discovers Docker Compose stacks via `com.docker.compose.project`
- [x] Discovers and separates standalone containers under **Unassigned Containers**
- [x] Displays live container states, health checks, CPU%, RAM usage/limit, Network RX/TX, and Block I/O
- [x] Displays container network connections and volume mounts
- [x] Interactive 3D topology (`Host`, `Compose Stacks`, `Containers`, `Networks`, `Volumes`) with hover inspection, camera controls, click-through navigation, and accessible 2D fallback
- [x] Real-time Socket.IO updates, live container log streaming with bounded windows, and Docker Engine events
- [x] Guarded container actions (`start`, `stop`, `restart`, `pause`, `unpause`) with confirmation modal, RBAC, CSRF, rate limiting, and MongoDB audit logging
- [x] Secret masking for environment variables and read-only network / volume-safe defaults
- [x] Multi-stage Node 24 Dockerfiles + Docker Compose + Nginx Proxy Manager configuration
