import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type {
  ContainerStats,
  DockerEventItem,
  HostMetrics,
  OverviewSummary,
  RealtimeConnectionStatus,
  RealtimeContainersPayload,
  RealtimeStatsPayload,
} from '@docker-universe/shared';
import { API_BASE } from '@/lib/api';
import { useAuth } from './AuthContext';

interface RealtimeContextValue {
  connectionStatus: RealtimeConnectionStatus;
  liveStats: Record<string, ContainerStats>;
  latestHostMetrics: HostMetrics | null;
  recentEvents: DockerEventItem[];
  selectedHostId: string;
  setSelectedHostId: (hostId: string) => void;
}

const DEFAULT_STATUS: RealtimeConnectionStatus = {
  connected: false,
  dockerConnected: false,
  adapter: 'dockerode',
  readOnly: false,
  timestamp: new Date().toISOString(),
};

const RealtimeContext = React.createContext<RealtimeContextValue | null>(null);

function parseSseData<T>(event: MessageEvent): T | null {
  try {
    return JSON.parse(String(event.data)) as T;
  } catch {
    return null;
  }
}

export function RealtimeProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [connectionStatus, setConnectionStatus] =
    React.useState<RealtimeConnectionStatus>(DEFAULT_STATUS);
  const [liveStats, setLiveStats] = React.useState<Record<string, ContainerStats>>({});
  const [latestHostMetrics, setLatestHostMetrics] = React.useState<HostMetrics | null>(null);
  const [recentEvents, setRecentEvents] = React.useState<DockerEventItem[]>([]);
  const [selectedHostId, setSelectedHostId] = React.useState('local-docker');

  React.useEffect(() => {
    if (!user) {
      setConnectionStatus(DEFAULT_STATUS);
      return;
    }

    const source = new EventSource(`${API_BASE}/stream`, { withCredentials: true });

    source.onopen = () => {
      setConnectionStatus((prev) => ({
        ...prev,
        connected: true,
        timestamp: new Date().toISOString(),
      }));
    };

    source.onerror = () => {
      setConnectionStatus((prev) => ({
        ...prev,
        connected: false,
        timestamp: new Date().toISOString(),
      }));
    };

    source.addEventListener('connection:status', (evt) => {
      const status = parseSseData<RealtimeConnectionStatus>(evt as MessageEvent);
      if (status) setConnectionStatus(status);
    });

    source.addEventListener('stats:update', (evt) => {
      const payload = parseSseData<RealtimeStatsPayload>(evt as MessageEvent);
      if (payload) setLiveStats(payload.containers);
    });

    source.addEventListener('host:metrics', (evt) => {
      const metrics = parseSseData<HostMetrics>(evt as MessageEvent);
      if (metrics) setLatestHostMetrics(metrics);
    });

    source.addEventListener('overview:update', (evt) => {
      const overview = parseSseData<OverviewSummary>(evt as MessageEvent);
      if (!overview) return;
      queryClient.setQueryData(['overview', selectedHostId], overview);
      queryClient.setQueryData(['stacks'], {
        stacks: overview.stacks,
        unassignedContainers: overview.unassignedContainers,
      });
    });

    source.addEventListener('containers:update', (evt) => {
      const payload = parseSseData<RealtimeContainersPayload>(evt as MessageEvent);
      if (!payload) return;
      queryClient.setQueryData(['containers', 'all', '', ''], {
        containers: payload.containers,
      });
      // Only refetch filtered container views or detail views if mounted
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const [key, state, search, stack] = query.queryKey;
          if (key === 'containers') {
            return !(state === 'all' && search === '' && stack === '');
          }
          return key === 'container' || key === 'stack';
        },
      });
    });

    source.addEventListener('docker:event', (evt) => {
      const event = parseSseData<DockerEventItem>(evt as MessageEvent);
      if (!event) return;
      setRecentEvents((prev) => [event, ...prev].slice(0, 50));
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      if (event.type === 'network') {
        void queryClient.invalidateQueries({ queryKey: ['networks'] });
        void queryClient.invalidateQueries({ queryKey: ['network'] });
      } else if (event.type === 'volume') {
        void queryClient.invalidateQueries({ queryKey: ['volumes'] });
      } else if (event.type === 'image') {
        void queryClient.invalidateQueries({ queryKey: ['images'] });
      }
    });

    return () => {
      source.close();
    };
  }, [user, queryClient, selectedHostId]);

  return (
    <RealtimeContext.Provider
      value={{
        connectionStatus,
        liveStats,
        latestHostMetrics,
        recentEvents,
        selectedHostId,
        setSelectedHostId,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime(): RealtimeContextValue {
  const ctx = React.useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside RealtimeProvider');
  return ctx;
}
