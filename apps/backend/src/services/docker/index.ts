import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import type { DockerAdapter } from './DockerAdapter.js';
import { DockerDiscoveryService } from './DockerDiscoveryService.js';
import { DockerodeAdapter } from './DockerodeAdapter.js';
import { MockDockerAdapter } from './MockDockerAdapter.js';

export function createDockerAdapter(): DockerAdapter {
  if (env.DOCKER_ADAPTER === 'mock') {
    logger.warn('Starting backend with MockDockerAdapter (DOCKER_ADAPTER=mock)');
    return new MockDockerAdapter();
  }
  logger.info(
    {
      socketPath: env.DOCKER_HOST ? undefined : env.DOCKER_SOCKET_PATH,
      dockerHost: env.DOCKER_HOST || undefined,
      readOnly: env.DOCKER_READ_ONLY,
    },
    'Starting backend with DockerodeAdapter',
  );
  return new DockerodeAdapter();
}

export const dockerAdapter: DockerAdapter = createDockerAdapter();
export const dockerDiscoveryService = new DockerDiscoveryService(dockerAdapter);

export type { DockerAdapter, LogQueryOptions } from './DockerAdapter.js';
export { buildInfrastructureGraph, buildStacksFromContainers, DockerDiscoveryService } from './DockerDiscoveryService.js';
export { DockerodeAdapter } from './DockerodeAdapter.js';
export { MockDockerAdapter } from './MockDockerAdapter.js';
