import type { CreateUserRequest, UpdateUserRequest, UserProfile } from '@docker-universe/shared';
import { isDatabaseConnected } from '../../config/database.js';
import { UserModel } from '../../models/User.js';
import { AppError, NotFoundError, UnauthorizedError, ValidationError } from '../../utils/errors.js';
import { hashPassword, toUserProfile, verifyPassword } from './AuthService.js';

function assertDbReady(): void {
  if (!isDatabaseConnected()) {
    throw new AppError('User database is unavailable', 503, 'DB_UNAVAILABLE');
  }
}

export async function listUsers(): Promise<UserProfile[]> {
  assertDbReady();
  const docs = await UserModel.find().sort({ createdAt: 1 });
  return docs.map(toUserProfile);
}

export async function createUserAccount(input: CreateUserRequest): Promise<UserProfile> {
  assertDbReady();

  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedUsername = input.username.trim();

  const existing = await UserModel.findOne({
    $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
  });
  if (existing) {
    const field = existing.username === normalizedUsername ? 'username' : 'email';
    throw new AppError(`A user with that ${field} already exists`, 409, 'USER_CONFLICT');
  }

  const created = await UserModel.create({
    username: normalizedUsername,
    email: normalizedEmail,
    passwordHash: hashPassword(input.password),
    role: input.role,
    isActive: input.isActive ?? true,
  });

  return toUserProfile(created);
}

export async function updateUserAccount(
  targetUserId: string,
  input: UpdateUserRequest,
  actorUserId: string,
): Promise<UserProfile> {
  assertDbReady();

  const userDoc = await UserModel.findById(targetUserId);
  if (!userDoc) {
    throw new NotFoundError('User', targetUserId);
  }

  const isSelf = String(userDoc._id) === actorUserId;
  if (isSelf) {
    if (input.isActive === false) {
      throw new ValidationError('You cannot deactivate your own currently signed-in account');
    }
    if (input.role && input.role !== 'admin') {
      throw new ValidationError('You cannot demote your own administrator role');
    }
  }

  const wasActiveAdmin = userDoc.role === 'admin' && userDoc.isActive;
  const willStillBeActiveAdmin =
    (input.role ?? userDoc.role) === 'admin' && (input.isActive ?? userDoc.isActive);

  if (wasActiveAdmin && !willStillBeActiveAdmin) {
    const otherActiveAdmins = await UserModel.countDocuments({
      _id: { $ne: userDoc._id },
      role: 'admin',
      isActive: true,
    });
    if (otherActiveAdmins === 0) {
      throw new ValidationError('At least one active administrator account must remain');
    }
  }

  if (input.email !== undefined) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const conflict = await UserModel.findOne({
      _id: { $ne: userDoc._id },
      email: normalizedEmail,
    });
    if (conflict) {
      throw new AppError('A user with that email already exists', 409, 'USER_CONFLICT');
    }
    userDoc.email = normalizedEmail;
  }

  if (input.role !== undefined) {
    userDoc.role = input.role;
  }
  if (input.isActive !== undefined) {
    userDoc.isActive = input.isActive;
  }
  if (input.password !== undefined) {
    userDoc.passwordHash = hashPassword(input.password);
  }

  await userDoc.save();
  return toUserProfile(userDoc);
}

export async function deleteUserAccount(
  targetUserId: string,
  actorUserId: string,
): Promise<{ username: string }> {
  assertDbReady();

  if (targetUserId === actorUserId) {
    throw new ValidationError('You cannot delete your own currently signed-in account');
  }

  const userDoc = await UserModel.findById(targetUserId);
  if (!userDoc) {
    throw new NotFoundError('User', targetUserId);
  }

  if (userDoc.role === 'admin' && userDoc.isActive) {
    const otherActiveAdmins = await UserModel.countDocuments({
      _id: { $ne: userDoc._id },
      role: 'admin',
      isActive: true,
    });
    if (otherActiveAdmins === 0) {
      throw new ValidationError('Cannot delete the last active administrator account');
    }
  }

  const username = userDoc.username;
  await userDoc.deleteOne();
  return { username };
}

export async function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  assertDbReady();

  const userDoc = await UserModel.findById(userId);
  if (!userDoc || !userDoc.isActive) {
    throw new NotFoundError('User', userId);
  }

  if (!verifyPassword(currentPassword, userDoc.passwordHash)) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  userDoc.passwordHash = hashPassword(newPassword);
  await userDoc.save();
}
