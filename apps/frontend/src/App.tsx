import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { RealtimeProvider } from '@/contexts/RealtimeContext';
import { ContainerDetailPage } from '@/pages/ContainerDetailPage';
import { ContainersPage } from '@/pages/ContainersPage';
import { EventsPage } from '@/pages/EventsPage';
import { HostMonitoringPage } from '@/pages/HostMonitoringPage';
import { ImagesPage } from '@/pages/ImagesPage';
import { LoginPage } from '@/pages/LoginPage';
import { NetworkDetailPage } from '@/pages/NetworkDetailPage';
import { NetworksPage } from '@/pages/NetworksPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { StackDetailPage } from '@/pages/StackDetailPage';
import { StacksPage } from '@/pages/StacksPage';
import { UsersPage } from '@/pages/UsersPage';
import { VolumeDetailPage } from '@/pages/VolumeDetailPage';
import { VolumesPage } from '@/pages/VolumesPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5_000,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoutes(): React.ReactElement {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050914] text-sm text-sky-300">
        Initializing Docker Universe session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Routes>
      <Route element={<DashboardLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/stacks" element={<StacksPage />} />
        <Route path="/stacks/:name" element={<StackDetailPage />} />
        <Route path="/containers" element={<ContainersPage />} />
        <Route path="/containers/:id" element={<ContainerDetailPage />} />
        <Route path="/networks" element={<NetworksPage />} />
        <Route path="/networks/:id" element={<NetworkDetailPage />} />
        <Route path="/volumes" element={<VolumesPage />} />
        <Route path="/volumes/:name" element={<VolumeDetailPage />} />
        <Route path="/images" element={<ImagesPage />} />
        <Route path="/host" element={<HostMonitoringPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function AppRoutes(): React.ReactElement {
  const { user, isLoading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={!isLoading && user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="/*" element={<ProtectedRoutes />} />
    </Routes>
  );
}

export function App(): React.ReactElement {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RealtimeProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
