import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Radio,
  Search,
  Server,
  Settings,
  Shield,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { HostInfo, OverviewSummary } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { useRealtime } from '@/contexts/RealtimeContext';
import { apiRequest } from '@/lib/api';

export function TopNav({ onMenuClick }: { onMenuClick: () => void }): React.ReactElement {
  const navigate = useNavigate();
  const { user, isAdmin, logout } = useAuth();
  const { connectionStatus, recentEvents, selectedHostId, setSelectedHostId } = useRealtime();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);

  const hostsQuery = useQuery({
    queryKey: ['hosts'],
    queryFn: () => apiRequest<{ hosts: HostInfo[] }>('/hosts'),
    staleTime: 30_000,
  });

  const overviewQuery = useQuery({
    queryKey: ['overview', selectedHostId],
    queryFn: () => apiRequest<OverviewSummary>('/overview'),
    staleTime: 15_000,
  });

  const hosts = hostsQuery.data?.hosts ?? [];

  const searchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !overviewQuery.data) return [];
    const results: Array<{ kind: string; label: string; to: string }> = [];

    for (const s of overviewQuery.data.stacks) {
      if (s.name.toLowerCase().includes(q)) {
        results.push({ kind: 'Stack', label: s.name, to: `/stacks/${encodeURIComponent(s.name)}` });
      }
    }
    for (const node of overviewQuery.data.graph.nodes) {
      if (node.kind === 'container' && node.label.toLowerCase().includes(q)) {
        results.push({
          kind: 'Container',
          label: node.label,
          to: `/containers/${encodeURIComponent(node.resourceId)}`,
        });
      } else if (node.kind === 'network' && node.label.toLowerCase().includes(q)) {
        results.push({
          kind: 'Network',
          label: node.label,
          to: `/networks/${encodeURIComponent(node.resourceId)}`,
        });
      } else if (node.kind === 'volume' && node.label.toLowerCase().includes(q)) {
        results.push({
          kind: 'Volume',
          label: node.label,
          to: `/volumes/${encodeURIComponent(node.resourceId)}`,
        });
      }
    }

    return results.slice(0, 8);
  }, [searchQuery, overviewQuery.data]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-sky-500/20 bg-[#070d1d]/85 px-4 backdrop-blur-xl lg:px-6">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        {/* Host selector */}
        <div className="hidden items-center gap-2 rounded-lg border border-sky-500/20 bg-slate-900/70 px-3 py-1.5 sm:flex">
          <Server className="h-4 w-4 text-sky-400" />
          <select
            aria-label="Select Docker Host"
            value={selectedHostId}
            onChange={(e) => setSelectedHostId(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none"
          >
            {hosts.length > 0 ? (
              hosts.map((h) => (
                <option key={h.id} value={h.id} className="bg-slate-900 text-slate-100">
                  {h.name} ({h.mode})
                </option>
              ))
            ) : (
              <option value="local-docker" className="bg-slate-900">
                Local Docker Host
              </option>
            )}
          </select>
        </div>

        {/* Connection status pill */}
        <div className="flex items-center gap-2">
          <Badge variant={connectionStatus.dockerConnected ? 'success' : 'danger'}>
            <Radio
              className={`h-3 w-3 ${connectionStatus.connected ? 'animate-pulse' : ''}`}
            />
            <span className="hidden md:inline">
              {connectionStatus.dockerConnected
                ? `Engine Online (${connectionStatus.adapter})`
                : 'Engine Offline'}
            </span>
          </Badge>
          {connectionStatus.readOnly && (
            <Badge variant="warning" className="hidden xl:inline-flex">
              Read-Only Mode
            </Badge>
          )}
        </div>
      </div>

      {/* Global Search */}
      <div className="relative hidden max-w-md flex-1 md:block">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
          placeholder="Search stacks, containers, networks, volumes..."
          className="pl-9"
        />
        {searchFocused && searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-11 z-50 rounded-xl border border-sky-500/30 bg-[#0a1226] p-1.5 shadow-2xl">
            {searchResults.map((item) => (
              <button
                key={`${item.kind}-${item.label}`}
                type="button"
                onMouseDown={() => {
                  navigate(item.to);
                  setSearchQuery('');
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-sky-500/15"
              >
                <span className="truncate font-medium">{item.label}</span>
                <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wider text-sky-300">
                  {item.kind}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right actions: User Management, Notifications & User Profile */}
      <div className="flex items-center gap-2">
        {isAdmin && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/users')}
            className="hidden sm:inline-flex"
          >
            <Users className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden lg:inline">User Management</span>
          </Button>
        )}

        <div className="relative">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {recentEvents.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
            )}
          </Button>
          {notifOpen && (
            <div className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-sky-500/30 bg-[#0a1226] p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Live Events
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate('/events');
                  }}
                  className="text-xs text-sky-400 hover:underline"
                >
                  View all
                </button>
              </div>
              {recentEvents.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  No recent Docker events captured yet.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {recentEvents.slice(0, 6).map((evt) => (
                    <div
                      key={evt.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sky-300">
                          {evt.type}:{evt.action}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(evt.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-slate-300">
                        {evt.actorName}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg border border-sky-500/20 bg-slate-900/70 px-2.5 py-1.5 text-sm hover:border-sky-400/40"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
              <UserIcon className="h-3.5 w-3.5" />
            </div>
            <span className="hidden font-medium text-slate-200 sm:inline">
              {user?.username ?? 'Guest'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-sky-500/30 bg-[#0a1226] p-2 shadow-2xl">
              <div className="border-b border-slate-800 px-3 py-2">
                <div className="text-sm font-semibold text-white">{user?.username}</div>
                <div className="text-xs text-slate-400">{user?.email}</div>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                  <Shield className="h-3 w-3" />
                  Role: {user?.role}
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/users');
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-sky-500/15 hover:text-sky-300"
                >
                  <Users className="h-4 w-4 text-sky-400" />
                  User Management
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800/70"
              >
                <Settings className="h-4 w-4 text-slate-400" />
                Settings &amp; Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  void logout();
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-300 hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
