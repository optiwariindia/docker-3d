import mongoose, { type Document, Schema } from 'mongoose';
import type { MonitoringPreferences } from '@docker-universe/shared';

export interface AppSettingsDocument extends Document {
  key: string;
  monitoring: MonitoringPreferences;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const appSettingsSchema = new Schema<AppSettingsDocument>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    monitoring: {
      statsIntervalMs: { type: Number, default: 3000 },
      containersIntervalMs: { type: Number, default: 10000 },
      topologyIntervalMs: { type: Number, default: 30000 },
      metricsRetentionDays: { type: Number, default: 7 },
      auditRetentionDays: { type: Number, default: 90 },
      enable3DByDefault: { type: Boolean, default: true },
      defaultLogTailLines: { type: Number, default: 200 },
    },
    updatedBy: { type: String, default: 'system' },
  },
  { timestamps: true },
);

export const AppSettingsModel = mongoose.model<AppSettingsDocument>('AppSettings', appSettingsSchema);
