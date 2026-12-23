import type { NextFunction, Request, Response } from 'express';
import type { CreateUserRequest, UpdateUserRequest } from '@docker-universe/shared';
import { recordAuditLog } from '../services/auth/AuditService.js';
import {
  createUserAccount,
  deleteUserAccount,
  listUsers,
  updateUserAccount,
} from '../services/auth/UserService.js';
import { UnauthorizedError } from '../utils/errors.js';

export async function listUsersController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const users = await listUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function createUserController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as CreateUserRequest;
    const user = await createUserAccount(body);

    if (req.user) {
      await recordAuditLog({
        userId: req.user.sub,
        username: req.user.username,
        role: req.user.role,
        action: 'user.create',
        targetType: 'user',
        targetId: user.id,
        targetName: user.username,
        status: 'success',
        details: `Created ${user.role} user '${user.username}'`,
        ipAddress: req.ip || '',
      });
    }

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function updateUserController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const targetId = String(req.params.id);
    const body = req.body as UpdateUserRequest;
    const user = await updateUserAccount(targetId, body, req.user.sub);

    const changedFields = [
      body.email !== undefined ? 'email' : null,
      body.role !== undefined ? `role=${body.role}` : null,
      body.isActive !== undefined ? `isActive=${String(body.isActive)}` : null,
      body.password !== undefined ? 'password' : null,
    ]
      .filter(Boolean)
      .join(', ');

    await recordAuditLog({
      userId: req.user.sub,
      username: req.user.username,
      role: req.user.role,
      action: 'user.update',
      targetType: 'user',
      targetId: user.id,
      targetName: user.username,
      status: 'success',
      details: changedFields ? `Updated user (${changedFields})` : 'Updated user',
      ipAddress: req.ip || '',
    });

    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function deleteUserController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const targetId = String(req.params.id);
    const { username } = await deleteUserAccount(targetId, req.user.sub);

    await recordAuditLog({
      userId: req.user.sub,
      username: req.user.username,
      role: req.user.role,
      action: 'user.delete',
      targetType: 'user',
      targetId,
      targetName: username,
      status: 'success',
      details: `Deleted user '${username}'`,
      ipAddress: req.ip || '',
    });

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
