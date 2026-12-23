import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Search, ShieldAlert, Trash2, Users } from 'lucide-react';
import type {
  CreateUserRequest,
  UpdateUserRequest,
  UserProfile,
  UserRole,
} from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, ApiError } from '@/lib/api';

const ROLE_BADGE_VARIANT: Record<UserRole, 'warning' | 'default' | 'muted'> = {
  admin: 'warning',
  operator: 'default',
  viewer: 'muted',
};

export function UsersPage(): React.ReactElement {
  const { user: currentUser, isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'all' | UserRole>('all');
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Create modal state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [createForm, setCreateForm] = React.useState<CreateUserRequest>({
    username: '',
    email: '',
    password: '',
    role: 'viewer',
    isActive: true,
  });

  // Edit modal state
  const [editingUser, setEditingUser] = React.useState<UserProfile | null>(null);
  const [editEmail, setEditEmail] = React.useState('');
  const [editRole, setEditRole] = React.useState<UserRole>('viewer');
  const [editActive, setEditActive] = React.useState(true);
  const [editPassword, setEditPassword] = React.useState('');

  // Delete confirmation modal state
  const [deletingUser, setDeletingUser] = React.useState<UserProfile | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiRequest<{ users: UserProfile[] }>('/users'),
    enabled: isAdmin,
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserRequest) =>
      apiRequest<{ user: UserProfile }>('/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setFeedback({ type: 'success', text: `Created user '${res.user.username}'.` });
      setCreateOpen(false);
      setCreateForm({ username: '', email: '', password: '', role: 'viewer', isActive: true });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create user',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateUserRequest }) =>
      apiRequest<{ user: UserProfile }>(`/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setFeedback({ type: 'success', text: `Updated user '${res.user.username}'.` });
      setEditingUser(null);
      setEditPassword('');
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update user',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setFeedback({
        type: 'success',
        text: `Deleted user '${deletingUser?.username ?? ''}'.`,
      });
      setDeletingUser(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to delete user',
      });
      setDeletingUser(null);
    },
  });

  if (!isAdmin) {
    return (
      <Card className="border-amber-500/30 p-6">
        <div className="flex items-center gap-3 text-amber-300">
          <ShieldAlert className="h-5 w-5" />
          <span className="font-semibold">Administrator Access Required</span>
        </div>
        <p className="mt-2 text-sm text-slate-400">
          Only administrator accounts can view and manage platform users.
        </p>
      </Card>
    );
  }

  const users = usersQuery.data?.users ?? [];
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    }
    return true;
  });

  const adminCount = users.filter((u) => u.role === 'admin' && u.isActive).length;
  const operatorCount = users.filter((u) => u.role === 'operator' && u.isActive).length;
  const viewerCount = users.filter((u) => u.role === 'viewer' && u.isActive).length;

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setEditEmail(u.email);
    setEditRole(u.role);
    setEditActive(u.isActive);
    setEditPassword('');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createMutation.mutate(createForm);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFeedback(null);

    const payload: UpdateUserRequest = {
      email: editEmail,
      role: editRole,
      isActive: editActive,
    };
    if (editPassword.trim()) {
      payload.password = editPassword.trim();
    }
    updateMutation.mutate({ id: editingUser.id, payload });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">User Management</h1>
          <p className="text-sm text-slate-400">
            Create accounts, assign RBAC roles (admin, operator, viewer), and manage access.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setFeedback(null);
            setCreateOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add User
        </Button>
      </div>

      {/* Role Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Total Users</div>
          <div className="mt-1 text-2xl font-bold text-white">{users.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Active Admins</div>
          <div className="mt-1 text-2xl font-bold text-amber-300">{adminCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Active Operators</div>
          <div className="mt-1 text-2xl font-bold text-sky-400">{operatorCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Active Viewers</div>
          <div className="mt-1 text-2xl font-bold text-slate-200">{viewerCount}</div>
        </Card>
      </div>

      {feedback && (
        <div
          className={
            feedback.type === 'success'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300'
              : 'rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300'
          }
        >
          {feedback.text}
        </div>
      )}

      {/* Filters & Users Table */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-500/15 pb-4">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-400" />
            Platform Accounts
          </CardTitle>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search username or email..."
                className="pl-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/60 p-1">
              {(['all', 'admin', 'operator', 'viewer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={
                    roleFilter === r
                      ? 'rounded-md bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-300'
                      : 'rounded-md px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200'
                  }
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {usersQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-slate-400">Loading users...</div>
          ) : usersQuery.isError ? (
            <div className="p-6 text-sm text-rose-300">
              {usersQuery.error instanceof Error ? usersQuery.error.message : 'Failed to load users'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 uppercase text-slate-400">
                    <th className="px-4 py-3">Username</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No matching user accounts found.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = u.id === currentUser?.id;
                      return (
                        <tr key={u.id} className="hover:bg-slate-900/40">
                          <td className="px-4 py-3 font-medium text-white">
                            <div className="flex items-center gap-2">
                              <span>{u.username}</span>
                              {isSelf && <Badge variant="default">you</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300">{u.email}</td>
                          <td className="px-4 py-3">
                            <Badge variant={ROLE_BADGE_VARIANT[u.role]}>{u.role}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={u.isActive ? 'success' : 'danger'}>
                              {u.isActive ? 'active' : 'disabled'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-400">
                            {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-400">
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => openEditModal(u)}
                                aria-label={`Edit ${u.username}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={isSelf}
                                onClick={() => setDeletingUser(u)}
                                aria-label={`Delete ${u.username}`}
                                title={isSelf ? 'Cannot delete your own account' : 'Delete user'}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New User</DialogTitle>
            <DialogDescription>
              Provision a new platform account with role-based permissions.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Username</label>
              <Input
                required
                minLength={2}
                maxLength={64}
                value={createForm.username}
                onChange={(e) => setCreateForm((s) => ({ ...s, username: e.target.value }))}
                placeholder="e.g. devops-operator"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Email</label>
              <Input
                type="email"
                required
                value={createForm.email}
                onChange={(e) => setCreateForm((s) => ({ ...s, email: e.target.value }))}
                placeholder="operator@example.com"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Initial Password</label>
              <Input
                type="password"
                required
                minLength={8}
                value={createForm.password}
                onChange={(e) => setCreateForm((s) => ({ ...s, password: e.target.value }))}
                placeholder="Minimum 8 characters"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Role</label>
              <select
                value={createForm.role}
                onChange={(e) =>
                  setCreateForm((s) => ({ ...s, role: e.target.value as UserRole }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              >
                <option value="viewer">viewer (Read-only observability)</option>
                <option value="operator">operator (Start / Stop / Restart containers)</option>
                <option value="admin">admin (Full platform &amp; user management)</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={createForm.isActive ?? true}
                onChange={(e) => setCreateForm((s) => ({ ...s, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950"
              />
              Account active immediately
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create User'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User: {editingUser?.username}</DialogTitle>
            <DialogDescription>
              Update email, role, account status, or reset password.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Email</label>
              <Input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Role</label>
              <select
                value={editRole}
                disabled={editingUser?.id === currentUser?.id}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-60"
              >
                <option value="viewer">viewer</option>
                <option value="operator">operator</option>
                <option value="admin">admin</option>
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-300">
                <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                Reset Password (optional)
              </label>
              <Input
                type="password"
                minLength={8}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Leave blank to keep existing password"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={editActive}
                disabled={editingUser?.id === currentUser?.id}
                onChange={(e) => setEditActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950"
              />
              Account active
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete User Confirmation Dialog */}
      <Dialog open={Boolean(deletingUser)} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
            <DialogDescription>
              Permanently remove{' '}
              <span className="font-mono font-semibold text-rose-300">
                {deletingUser?.username}
              </span>
              ? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDeletingUser(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deletingUser && deleteMutation.mutate(deletingUser.id)}
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
