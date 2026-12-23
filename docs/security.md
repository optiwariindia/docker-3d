# Security Architecture & Hardening Guide

## 1. Docker Socket Isolation

- **Never expose the Docker socket to the browser.** Only the backend service communicates with the Docker Engine API.
- **No unauthenticated TCP Docker API.** Do not expose port `2375` publicly.
- **Read-Only Socket Proxy (Recommended for Monitoring):**
  Enable the `socket-proxy` Compose profile (`tecnativa/docker-socket-proxy:0.3.0`) with `POST=0`, `DELETE=0`, `EXEC=0`, and `SECRETS=0`, and set:
  ```env
  DOCKER_HOST=tcp://docker-socket-proxy:2375
  DOCKER_SOCKET_PATH=
  DOCKER_READ_ONLY=true
  ```
  **Documented Limitation:** Because a read-only proxy sets `POST=0`, container lifecycle mutations (`start`, `stop`, `restart`, `pause`, `unpause`) are intentionally blocked and return HTTP `403 DOCKER_READ_ONLY`. Deployments that require container lifecycle controls must either allow specific `POST` routes on a hardened proxy or mount `/var/run/docker.sock` directly on a dedicated internal management host protected by RBAC, CSRF, and audit logging.

## 2. Authentication, RBAC & CSRF

- **HttpOnly JWT Cookies (`du_access_token`)**: JWT tokens are stored strictly in `HttpOnly` cookies (inaccessible to `document.cookie` / XSS). Set `COOKIE_SECURE=true` behind HTTPS/Nginx Proxy Manager.
- **Role-Based Access Control (RBAC)**:
  - `viewer`: Read-only monitoring across stacks, containers, logs, networks, volumes, images, host metrics, and events.
  - `operator`: Monitoring + container lifecycle controls (`start`, `stop`, `restart`, `pause`, `unpause`).
  - `admin`: Operator permissions + global monitoring preferences and host configuration management.
- **Double-Submit CSRF Protection**: State-changing endpoints (`POST`, `PATCH`, `PUT`, `DELETE`) verify that the `X-CSRF-Token` request header matches the `du_csrf_token` cookie using constant-time comparison (`crypto.timingSafeEqual`).
- **Rate Limiting**: Separate rate limiters protect `/api/v1/*`, `/api/v1/auth/login`, and `/api/v1/containers/:id/*` mutations.

## 3. Secret Masking & Safeguards

- **Environment Variable Masking**: `sanitizeEnvList` masks values for keys matching `PASSWORD`, `SECRET`, `TOKEN`, `KEY`, `AUTH`, `CREDENTIAL`, `DSN`, `MONGO_URI`, `DATABASE_URL`, etc., as well as embedded `user:password@host` URLs before sending `ContainerDetail` responses to clients.
- **Volume & Network Safety**:
  - Network management is strictly **read-only** in v1 (no network creation or deletion endpoints).
  - Volumes are **never deleted automatically**; no volume prune/delete endpoint is exposed without explicit safeguards.
- **Audit Logging**: All logins, logouts, settings updates, and container lifecycle actions (both successes and failures) are persisted to MongoDB `auditlogs` with configurable TTL retention (`AUDIT_RETENTION_DAYS`).
