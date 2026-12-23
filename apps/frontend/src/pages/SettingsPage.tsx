import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Save, Server, Shield } from 'lucide-react';
import type {
  AppSettings,
  AuditLogEntry,
  HostConfigItem,
  MonitoringPreferences,
} from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, ApiError } from '@/lib/api';

export function SettingsPage(): React.ReactElement {
  const { isAdmin, canManageContainers } = useAuth();
  const queryClient = useQueryClient();
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [passwordMessage, setPasswordMessage] = React.useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiRequest<AppSettings>('/settings'),
  });

  const hostsQuery = useQuery({
    queryKey: ['host-configs'],
    queryFn: () => apiRequest<{ hosts: HostConfigItem[] }>('/host-configs'),
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiRequest<{ items: AuditLogEntry[]; total: number }>('/audit-logs?limit=25'),
    enabled: canManageContainers,
  });

  const [formState, setFormState] = React.useState<MonitoringPreferences>({
    statsIntervalMs: 3000,
    containersIntervalMs: 10000,
    topologyIntervalMs: 30000,
    metricsRetentionDays: 7,
    auditRetentionDays: 90,
    enable3DByDefault: true,
    defaultLogTailLines: 200,
  });

  React.useEffect(() => {
    if (settingsQuery.data?.monitoring) {
      setFormState(settingsQuery.data.monitoring);
    }
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (monitoring: MonitoringPreferences) =>
      apiRequest<AppSettings>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({ monitoring }),
      }),
    onSuccess: () => {
      setSaveMessage('Monitoring preferences saved to MongoDB.');
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => {
      setSaveMessage(err instanceof ApiError ? err.message : 'Failed to update settings');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      apiRequest<{ updated: boolean }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({ type: 'success', text: 'Your password has been updated.' });
    },
    onError: (err) => {
      setPasswordMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to change password',
      });
    },
  });

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    passwordMutation.mutate({ currentPassword, newPassword });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Platform Settings &amp; Audit</h1>
        <p className="text-sm text-slate-400">
          Configure monitoring polling intervals, metric retention, Docker host targets, and review
          operator audit logs.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Monitoring Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>Monitoring &amp; Retention Preferences</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Stats Polling (ms)
                </label>
                <Input
                  type="number"
                  value={formState.statsIntervalMs}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, statsIntervalMs: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Container Inventory (ms)
                </label>
                <Input
                  type="number"
                  value={formState.containersIntervalMs}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, containersIntervalMs: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Network/Volume Discovery (ms)
                </label>
                <Input
                  type="number"
                  value={formState.topologyIntervalMs}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, topologyIntervalMs: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Metrics Retention (days)
                </label>
                <Input
                  type="number"
                  value={formState.metricsRetentionDays}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, metricsRetentionDays: Number(e.target.value) }))
                  }
                />
              </div>
            </div>

            {saveMessage && (
              <p className="text-xs text-sky-300">{saveMessage}</p>
            )}

            {isAdmin ? (
              <Button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate(formState)}
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? 'Saving...' : 'Save Preferences'}
              </Button>
            ) : (
              <p className="text-xs text-slate-500">
                Administrator privileges required to modify global monitoring preferences.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Configured Docker Hosts */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-4 w-4 text-sky-400" />
              Configured Docker Hosts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(hostsQuery.data?.hosts ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">
                Using environment-configured Docker connection.
              </p>
            ) : (
              hostsQuery.data?.hosts.map((host) => (
                <div
                  key={host.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{host.name}</span>
                    <div className="flex gap-1.5">
                      <Badge variant="default">{host.mode}</Badge>
                      {host.readOnly && <Badge variant="warning">read-only</Badge>}
                    </div>
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-400">{host.endpoint}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Change My Password */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-300" />
            Account Security &amp; Password
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Current Password</label>
              <Input
                type="password"
                required
                minLength={6}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">New Password</label>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Confirm New Password</label>
              <Input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
              <Button type="submit" disabled={passwordMutation.isPending}>
                <KeyRound className="h-4 w-4" />
                {passwordMutation.isPending ? 'Updating...' : 'Update Password'}
              </Button>
              {passwordMessage && (
                <span
                  className={
                    passwordMessage.type === 'success'
                      ? 'text-xs text-emerald-300'
                      : 'text-xs text-rose-300'
                  }
                >
                  {passwordMessage.text}
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Audit Logs */}
      {canManageContainers && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-amber-300" />
              Security &amp; Action Audit Log
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 uppercase text-slate-400">
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">User</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Target</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {(auditQuery.data?.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No audit entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditQuery.data?.items.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 font-mono text-slate-400">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-sky-300">
                          {log.username} ({log.role})
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-amber-300">{log.action}</td>
                        <td className="py-2.5 pr-4 text-slate-200">{log.targetName}</td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={log.status === 'success' ? 'success' : 'danger'}>
                            {log.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-slate-400">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
