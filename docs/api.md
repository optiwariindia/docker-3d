# REST API & Socket.IO Reference (`/api/v1`)

## Authentication Endpoints

- `GET /api/v1/auth/csrf` — Returns/sets CSRF cookie token.
- `POST /api/v1/auth/login` — Body: `{ username, password }`. Sets `HttpOnly` JWT cookie (`du_access_token`) and CSRF cookie (`du_csrf_token`).
- `POST /api/v1/auth/logout` — Clears auth cookies (requires auth + CSRF).
- `GET /api/v1/auth/me` — Returns current `UserProfile` + CSRF token.

## Infrastructure & Monitoring Endpoints (Authenticated)

- `GET /api/v1/health` — Public health & Docker connectivity check.
- `GET /api/v1/hosts` — Discovered/configured Docker host status.
- `GET /api/v1/overview` — Summary counts, host metrics, Compose stacks, unassigned containers, and `InfrastructureGraph`.
- `GET /api/v1/stacks` — List Compose stacks + `unassignedContainers`.
- `GET /api/v1/stacks/:name` — Stack overview, containers, networks, and volumes.
- `GET /api/v1/containers` — Query params: `search`, `state` (`all|running|stopped|paused|unhealthy`), `stack`.
- `GET /api/v1/containers/:id` — Full inspection details with masked environment variables.
- `GET /api/v1/containers/:id/stats` — Current live stats + aggregated historical time series (`?hours=1`).
- `GET /api/v1/containers/:id/logs` — Bounded logs (`?tail=200&stream=all|stdout|stderr&search=...`).
- `GET /api/v1/networks` — Read-only list of Docker networks.
- `GET /api/v1/networks/:id` — Network IPAM details & connected containers.
- `GET /api/v1/volumes` — List of Docker volumes & associated containers.
- `GET /api/v1/volumes/:name` — Volume metadata, mount paths, and usage note.
- `GET /api/v1/images` — Local Docker images and usage counts.
- `GET /api/v1/host/metrics` — Host CPU, RAM, disk, interfaces, uptime, Docker Engine version, and historical series.
- `GET /api/v1/events` — Recent Docker Engine events (`?limit=100&type=all|container|network|volume|image|daemon`).
- `GET /api/v1/settings` / `PATCH /api/v1/settings` (`admin` role required for `PATCH`).
- `GET /api/v1/audit-logs` (`admin` or `operator` role required).

## Container Lifecycle Actions (`admin` or `operator` + CSRF + `confirm: true`)

- `POST /api/v1/containers/:id/start`
- `POST /api/v1/containers/:id/stop` — Body: `{ "confirm": true, "timeoutSeconds": 10 }`
- `POST /api/v1/containers/:id/restart` — Body: `{ "confirm": true, "timeoutSeconds": 10 }`
- `POST /api/v1/containers/:id/pause` — Body: `{ "confirm": true }`
- `POST /api/v1/containers/:id/unpause`

## Socket.IO Events

Authentication uses the `du_access_token` `HttpOnly` cookie on the WebSocket handshake.

**Server → Client**:
- `connection:status`
- `overview:update`
- `containers:update`
- `stats:update`
- `host:metrics`
- `docker:event`
- `container:log`

**Client → Server**:
- `subscribe:host` (`hostId`)
- `subscribe:container` (`containerId`)
- `unsubscribe:container` (`containerId`)
- `subscribe:logs` (`{ containerId, tail }`)
- `unsubscribe:logs` (`containerId`)
