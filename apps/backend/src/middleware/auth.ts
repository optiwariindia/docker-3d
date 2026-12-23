import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@docker-universe/shared';
import { verifyAccessToken, type JwtTokenPayload } from '../services/auth/AuthService.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export const ACCESS_TOKEN_COOKIE = 'du_access_token';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: JwtTokenPayload;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[ACCESS_TOKEN_COOKIE] as string | undefined;
  if (!token) {
    next(new UnauthorizedError('Authentication cookie is missing'));
    return;
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new ForbiddenError(
          `Role '${req.user.role}' is not authorized to perform this operation`,
        ),
      );
      return;
    }

    next();
  };
}
