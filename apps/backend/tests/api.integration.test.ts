import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ACCESS_TOKEN_COOKIE } from '../src/middleware/auth.js';
import { CSRF_COOKIE_NAME } from '../src/middleware/csrf.js';
import { signAccessToken } from '../src/services/auth/AuthService.js';

process.env.NODE_ENV = 'test';
process.env.DOCKER_ADAPTER = 'mock';

describe('API v1 integration tests', () => {
  const app = createApp();
  let viewerCookie: string;
  let operatorCookie: string;
  const csrfToken = 'test-csrf-token-0123456789abcdef';

  beforeAll(() => {
    const viewerJwt = signAccessToken({ sub: 'u1', username: 'viewer1', role: 'viewer' });
    const operatorJwt = signAccessToken({ sub: 'u2', username: 'op1', role: 'operator' });
    viewerCookie = `${ACCESS_TOKEN_COOKIE}=${viewerJwt}; ${CSRF_COOKIE_NAME}=${csrfToken}`;
    operatorCookie = `${ACCESS_TOKEN_COOKIE}=${operatorJwt}; ${CSRF_COOKIE_NAME}=${csrfToken}`;
  });

  it('allows public health check without authentication', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.docker.connected).toBe(true);
  });

  it('rejects unauthenticated requests to monitoring endpoints', async () => {
    const res = await request(app).get('/api/v1/overview');
    expect(res.status).toBe(401);
  });

  it('returns discovered stacks, containers, networks, volumes, and masked secrets when authenticated', async () => {
    const overview = await request(app)
      .get('/api/v1/overview')
      .set('Cookie', viewerCookie);
    expect(overview.status).toBe(200);
    expect(overview.body.counts.totalStacks).toBe(3);

    const containersRes = await request(app)
      .get('/api/v1/containers')
      .set('Cookie', viewerCookie);
    expect(containersRes.status).toBe(200);
    const firstId = containersRes.body.containers[0].id as string;

    const detailRes = await request(app)
      .get(`/api/v1/containers/${firstId}`)
      .set('Cookie', viewerCookie);
    expect(detailRes.status).toBe(200);
    const secretEnv = detailRes.body.env.find((e: { key: string }) => e.key === 'CF_API_TOKEN');
    expect(secretEnv.masked).toBe(true);
    expect(secretEnv.value).not.toContain('live_cf_secret_987654');
  });

  it('enforces RBAC, CSRF, and confirmation on container lifecycle actions', async () => {
    const listRes = await request(app)
      .get('/api/v1/containers')
      .set('Cookie', operatorCookie);
    const targetId = listRes.body.containers[0].id as string;

    // Missing CSRF
    const noCsrf = await request(app)
      .post(`/api/v1/containers/${targetId}/stop`)
      .set('Cookie', operatorCookie)
      .send({ confirm: true });
    expect(noCsrf.status).toBe(403);

    // Viewer role forbidden even with CSRF
    const viewerAttempt = await request(app)
      .post(`/api/v1/containers/${targetId}/stop`)
      .set('Cookie', viewerCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ confirm: true });
    expect(viewerAttempt.status).toBe(403);

    // Operator without explicit confirmation rejected
    const noConfirm = await request(app)
      .post(`/api/v1/containers/${targetId}/stop`)
      .set('Cookie', operatorCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(noConfirm.status).toBe(400);

    // Operator with CSRF and confirmation succeeds
    const ok = await request(app)
      .post(`/api/v1/containers/${targetId}/stop`)
      .set('Cookie', operatorCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ confirm: true });
    expect(ok.status).toBe(200);
    expect(ok.body.ok).toBe(true);
  });
});
