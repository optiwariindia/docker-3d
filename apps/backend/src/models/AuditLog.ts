import mongoose, { type Document, Schema } from 'mongoose';
import type { UserRole } from '@docker-universe/shared';

export interface AuditLogDocument extends Document {
  userId: string;
  username: string;
  role: UserRole;
  action: string;
  targetType: 'container' | 'host' | 'settings' | 'auth' | 'user';
  targetId: string;
  targetName: string;
  hostId: string;
  status: 'success' | 'failure';
  details: string;
  ipAddress: string;
  timestamp: Date;
  expiresAt: Date;
}

const auditLogSchema = new Schema<AuditLogDocument>(
  {
    userId: { type: String, required: true },
    username: { type: String, required: true },
    role: { type: String, enum: ['admin', 'operator', 'viewer'], required: true },
    action: { type: String, required: true, index: true },
    targetType: { type: String, enum: ['container', 'host', 'settings', 'auth', 'user'], required: true },
    targetId: { type: String, required: true },
    targetName: { type: String, required: true },
    hostId: { type: String, default: 'local-docker' },
    status: { type: String, enum: ['success', 'failure'], required: true },
    details: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
    timestamp: { type: Date, default: () => new Date(), index: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: false },
);

auditLogSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuditLogModel = mongoose.model<AuditLogDocument>('AuditLog', auditLogSchema);
