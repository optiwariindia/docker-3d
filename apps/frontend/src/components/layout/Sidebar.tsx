import * as React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Box,
  Cpu,
  Disc,
  HardDrive,
  Layers,
  LayoutDashboard,
  Network,
  Orbit,
  Settings,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true, adminOnly: false },
  { to: '/stacks', label: 'Stacks', icon: Layers, adminOnly: false },
  { to: '/containers', label: 'Containers', icon: Box, adminOnly: false },
  { to: '/networks', label: 'Networks', icon: Network, adminOnly: false },
  { to: '/volumes', label: 'Volumes', icon: HardDrive, adminOnly: false },
  { to: '/images', label: 'Images', icon: Disc, adminOnly: false },
  { to: '/host', label: 'Host Monitoring', icon: Cpu, adminOnly: false },
  { to: '/events', label: 'Events', icon: Activity, adminOnly: false },
  { to: '/users', label: 'User Management', icon: Users, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings, adminOnly: false },
];

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}): React.ReactElement {
  const { isAdmin } = useAuth();
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sky-500/20 bg-[#070d1d]/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-sky-500/20 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-slate-950 shadow-glow">
            <Orbit className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-white">
              DOCKER <span className="text-sky-400">UNIVERSE</span>
            </div>
            <div className="text-[11px] font-medium text-amber-300/80">
              3D Infra Observatory
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'border border-sky-400/35 bg-sky-500/15 text-sky-300 shadow-sm shadow-sky-500/10'
                      : 'border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-sky-500/15 p-4 text-xs text-slate-500">
          <div className="flex items-center justify-between">
            <span>API Version</span>
            <span className="font-mono text-sky-400">v1</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Security</span>
            <span className="font-mono text-emerald-400">HttpOnly + CSRF</span>
          </div>
        </div>
      </aside>
    </>
  );
}
