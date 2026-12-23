import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Infrastructure2DFallback } from '../src/components/topology/Infrastructure2DFallback';

describe('Infrastructure2DFallback', () => {
  it('renders host, stacks, unassigned containers, networks, and volumes accessibly', () => {
    render(
      <MemoryRouter>
        <Infrastructure2DFallback
          graph={{
            hostId: 'local-docker',
            generatedAt: new Date().toISOString(),
            nodes: [
              {
                id: 'host:local',
                kind: 'host',
                label: 'prod-docker-01',
                subtitle: '2 containers',
                resourceId: 'local',
              },
              {
                id: 'stack:web',
                kind: 'stack',
                label: 'web-stack',
                subtitle: '1/1 running',
                status: 'healthy',
                resourceId: 'web-stack',
              },
              {
                id: 'container:c1',
                kind: 'container',
                label: 'web-nginx',
                stackName: 'web-stack',
                status: 'running',
                cpuPercent: 3.4,
                memoryUsageBytes: 64 * 1024 * 1024,
                resourceId: 'c1',
              },
              {
                id: 'container:c2',
                kind: 'container',
                label: 'standalone-redis',
                stackName: null,
                status: 'running',
                resourceId: 'c2',
              },
              {
                id: 'network:n1',
                kind: 'network',
                label: 'frontend_net',
                containerCount: 1,
                resourceId: 'n1',
              },
              {
                id: 'volume:v1',
                kind: 'volume',
                label: 'nginx_cache',
                containerCount: 1,
                resourceId: 'v1',
              },
            ],
            edges: [],
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('prod-docker-01')).toBeInTheDocument();
    expect(screen.getByText('web-stack')).toBeInTheDocument();
    expect(screen.getByText('web-nginx')).toBeInTheDocument();
    expect(screen.getByText('standalone-redis')).toBeInTheDocument();
    expect(screen.getByText(/frontend_net/)).toBeInTheDocument();
    expect(screen.getByText(/nginx_cache/)).toBeInTheDocument();
  });
});
