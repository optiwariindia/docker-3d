# Architecture — Docker Universe

Docker Universe is structured as a TypeScript monorepo using npm workspaces:

- **`packages/shared`**: Shared TypeScript domain interfaces (`ContainerSummary`, `StackSummary`, `NetworkDetail`, `VolumeDetail`, `HostMetrics`, `InfrastructureGraph`, Socket.IO event contracts), Zod validation schemas, secret-masking utilities (`sanitizeEnvList`), and byte/uptime formatters.
- **`apps/backend`**: Node.js 24 + Express.js + Socket.IO + Mongoose API server.
  - **Docker Adapter Pattern**: `DockerAdapter` abstracts Docker Engine access into `DockerodeAdapter` (real Docker Engine via Unix socket, read-only socket proxy, or TLS TCP) and `MockDockerAdapter` (explicit dev/test fallback when `DOCKER_ADAPTER=mock`).
  - **Docker Discovery Service**: Groups containers by `com.docker.compose.project` labels into Compose stacks while preserving an explicit **Unassigned Containers** group, and builds the `InfrastructureGraph` (host, stacks, containers, networks, volumes) used by both the 3D WebGL scene and the 2D accessible fallback.
  - **Realtime Monitor Service**: Runs non-overlapping polling loops (default 3s stats, 10s inventory, 30s topology), subscribes to `docker.getEvents()`, manages Socket.IO log streaming rooms with automatic cleanup, and aggregates 3s samples into 1-minute MongoDB buckets with TTL expiration.
- **`apps/frontend`**: React 18 + Vite + Tailwind CSS + Three.js / React Three Fiber / `@react-three/drei` + Recharts + TanStack Query + Socket.IO Client.
  - Consumes REST snapshots for initial page loads and subscribes to incremental Socket.IO telemetry (`stats:update`, `host:metrics`, `containers:update`, `overview:update`, `docker:event`, `container:log`).
  - Wraps the WebGL `<Canvas>` in an ErrorBoundary that degrades gracefully to `Infrastructure2DFallback`.
