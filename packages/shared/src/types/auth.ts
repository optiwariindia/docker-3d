export type UserRole = 'admin' | 'operator' | 'viewer';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface AuthResponse {
  user: UserProfile;
  csrfToken: string;
}

export interface CreateUserRequest {
  username: string;
  email: string;
  password: string;
  role: UserRole;
  isActive?: boolean;
}

export interface UpdateUserRequest {
  email?: string;
  role?: UserRole;
  isActive?: boolean;
  password?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface AuditLogEntry {
  id: string;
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
  timestamp: string;
}

export interface MonitoringPreferences {
  statsIntervalMs: number;
  containersIntervalMs: number;
  topologyIntervalMs: number;
  metricsRetentionDays: number;
  auditRetentionDays: number;
  enable3DByDefault: boolean;
  defaultLogTailLines: number;
}

export interface AppSettings {
  id: string;
  monitoring: MonitoringPreferences;
  updatedAt: string;
  updatedBy: string;
}

export interface HostConfigItem {
  id: string;
  name: string;
  mode: 'socket' | 'proxy' | 'tcp-tls' | 'mock';
  endpoint: string;
  isDefault: boolean;
  isEnabled: boolean;
  readOnly: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}
