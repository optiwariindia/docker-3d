export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Insufficient permissions for this action') {
    super(message, 403, 'FORBIDDEN');
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, identifier?: string) {
    const msg = identifier ? `${resource} '${identifier}' was not found` : `${resource} not found`;
    super(msg, 404, 'NOT_FOUND');
    this.name = 'NotFoundError';
  }
}

export class ReadOnlyDockerProxyError extends AppError {
  constructor(action: string) {
    super(
      `Docker endpoint is configured in read-only mode or blocked '${action}'. Use a privileged management host or disable read-only mode to execute container mutations.`,
      403,
      'DOCKER_READ_ONLY',
    );
    this.name = 'ReadOnlyDockerProxyError';
  }
}

export class DockerUnavailableError extends AppError {
  constructor(message = 'Docker Engine is currently unreachable') {
    super(message, 503, 'DOCKER_UNAVAILABLE');
    this.name = 'DockerUnavailableError';
  }
}
