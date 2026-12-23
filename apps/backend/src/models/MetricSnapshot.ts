import mongoose, { type Document, Schema } from 'mongoose';

export interface MetricSnapshotDocument extends Document {
  scope: 'host' | 'container';
  hostId: string;
  targetId: string;
  bucketStart: Date;
  cpuPercent: number;
  memoryUsageBytes: number;
  memoryLimitBytes: number;
  memoryPercent: number;
  networkRxBytes: number;
  networkTxBytes: number;
  blockReadBytes: number;
  blockWriteBytes: number;
  sampleCount: number;
  expiresAt: Date;
}

const metricSnapshotSchema = new Schema<MetricSnapshotDocument>(
  {
    scope: { type: String, enum: ['host', 'container'], required: true, index: true },
    hostId: { type: String, required: true, index: true },
    targetId: { type: String, required: true, index: true },
    bucketStart: { type: Date, required: true, index: true },
    cpuPercent: { type: Number, required: true },
    memoryUsageBytes: { type: Number, required: true },
    memoryLimitBytes: { type: Number, default: 0 },
    memoryPercent: { type: Number, required: true },
    networkRxBytes: { type: Number, default: 0 },
    networkTxBytes: { type: Number, default: 0 },
    blockReadBytes: { type: Number, default: 0 },
    blockWriteBytes: { type: Number, default: 0 },
    sampleCount: { type: Number, default: 1 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: false },
);

metricSnapshotSchema.index({ scope: 1, targetId: 1, bucketStart: -1 });
metricSnapshotSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const MetricSnapshotModel = mongoose.model<MetricSnapshotDocument>(
  'MetricSnapshot',
  metricSnapshotSchema,
);
