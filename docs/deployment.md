# Deployment Guide (Docker Compose + Nginx Proxy Manager)

## 1. Environment Preparation

```bash
cp .env.example .env
```

Generate a strong JWT secret and update `.env`:

```bash
openssl rand -base64 48
```

Set `JWT_SECRET`, `INITIAL_ADMIN_PASSWORD`, `CORS_ORIGIN`, and (for HTTPS behind Nginx Proxy Manager) `COOKIE_SECURE=true`.

## 2. Standard Production Deployment (Full Monitoring + Container Control)

> Note: Check the host `docker` group GID (`getent group docker | cut -d: -f3`) and uncomment `group_add` on the `backend` service in `docker-compose.yml` so the non-root `node` user can access `/var/run/docker.sock`.

```bash
docker compose up -d --build
```

Verify health:

```bash
docker compose ps
docker compose logs -f backend
```

## 3. Read-Only Monitoring Deployment (Docker Socket Proxy)

To run with zero write access to Docker Engine:

1. In `.env`, set:
   ```env
   DOCKER_HOST=tcp://docker-socket-proxy:2375
   DOCKER_SOCKET_PATH=
   DOCKER_READ_ONLY=true
   ```
2. Remove the `/var/run/docker.sock` volume bind from the `backend` service in `docker-compose.yml`.
3. Start with the `socket-proxy` profile:
   ```bash
   docker compose --profile socket-proxy up -d --build
   ```

## 4. Nginx Proxy Manager (NPM) Configuration

1. Ensure `frontend` and Nginx Proxy Manager share a Docker network (for example, uncomment `external: true` / `name: nginx_proxy_manager_default` under `networks.npm_proxy` in `docker-compose.yml`).
2. In Nginx Proxy Manager, create a **Proxy Host**:
   - **Domain Names**: `universe.example.com`
   - **Scheme**: `http`
   - **Forward Hostname / IP**: `docker-universe-frontend`
   - **Forward Port**: `80`
   - **Websockets Support**: **ON** (required for Socket.IO `/socket.io/`)
   - **Block Common Exploits**: **ON**
3. Under **SSL**, enable Let's Encrypt SSL + **Force SSL** + **HTTP/2 Support**.
4. In `.env`, update `CORS_ORIGIN=https://universe.example.com` and `COOKIE_SECURE=true`, then recreate the backend:
   ```bash
   docker compose up -d backend
   ```
