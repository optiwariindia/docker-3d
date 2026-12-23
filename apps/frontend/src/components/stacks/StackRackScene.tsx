import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Grid, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Cable, Eye, EyeOff, RotateCcw } from 'lucide-react';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type {
  ContainerStats,
  ContainerSummary,
  NetworkSummary,
  StackSummary,
  VolumeSummary,
} from '@docker-universe/shared';
import { formatBytes, formatPercent } from '@docker-universe/shared';
import { Button } from '@/components/ui/Button';
import { useRealtime } from '@/contexts/RealtimeContext';
import {
  NetworkSwitchDevice,
  PatchCable3D,
  ServerRackCabinet,
  VolumeStorageDevice,
  type RackHoveredItem,
} from './rackDevices';
import { computeRackLayout } from './rackLayout';

export interface StackRackSceneProps {
  stacks: StackSummary[];
  containers: ContainerSummary[];
  unassignedContainers?: ContainerSummary[];
  networks: NetworkSummary[];
  volumes: VolumeSummary[];
  heightClassName?: string;
  showStandaloneToggle?: boolean;
  fallback?: React.ReactNode;
}

class RackWebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function StackRackScene({
  stacks,
  containers,
  unassignedContainers = [],
  networks,
  volumes,
  heightClassName = 'h-[620px]',
  showStandaloneToggle = true,
  fallback,
}: StackRackSceneProps): React.ReactElement {
  const navigate = useNavigate();
  const { liveStats } = useRealtime();
  const controlsRef = React.useRef<OrbitControlsImpl | null>(null);

  const [hoveredItem, setHoveredItem] = React.useState<RackHoveredItem | null>(null);
  const [showNetworks, setShowNetworks] = React.useState(true);
  const [showVolumes, setShowVolumes] = React.useState(true);
  const [showStandalone, setShowStandalone] = React.useState(true);
  const [cableMode, setCableMode] = React.useState<'all' | 'hover' | 'off'>('all');

  const layout = React.useMemo(
    () =>
      computeRackLayout({
        stacks,
        containers,
        unassignedContainers,
        networks,
        volumes,
        showStandalone: showStandaloneToggle ? showStandalone : false,
      }),
    [stacks, containers, unassignedContainers, networks, volumes, showStandaloneToggle, showStandalone],
  );

  const hoveredServerId = hoveredItem?.kind === 'server' ? hoveredItem.container.id : null;
  const hoveredDeviceId =
    hoveredItem?.kind === 'network'
      ? `network:${hoveredItem.network.id}`
      : hoveredItem?.kind === 'volume'
        ? `volume:${hoveredItem.volume.name}`
        : null;
  const hoveredRackServerIds = React.useMemo(() => {
    if (hoveredItem?.kind !== 'rack') return null;
    return new Set(hoveredItem.rack.servers.map((s) => s.container.id));
  }, [hoveredItem]);

  const hasAnyHover = Boolean(hoveredServerId || hoveredDeviceId || hoveredRackServerIds);

  const handleResetCamera = () => {
    controlsRef.current?.reset();
  };

  const handleSelectStack = React.useCallback(
    (name: string) => {
      navigate(`/stacks/${encodeURIComponent(name)}`);
    },
    [navigate],
  );

  const handleSelectContainer = React.useCallback(
    (id: string) => {
      navigate(`/containers/${encodeURIComponent(id)}`);
    },
    [navigate],
  );

  const handleSelectNetwork = React.useCallback(
    (id: string) => {
      navigate(`/networks/${encodeURIComponent(id)}`);
    },
    [navigate],
  );

  const handleSelectVolume = React.useCallback(
    (name: string) => {
      navigate(`/volumes/${encodeURIComponent(name)}`);
    },
    [navigate],
  );

  const cycleCableMode = () => {
    setCableMode((prev) => (prev === 'all' ? 'hover' : prev === 'hover' ? 'off' : 'all'));
  };

  const defaultCameraPos: [number, number, number] = [
    0,
    Math.max(7.5, layout.boundsCenter[1] * 2.1),
    layout.recommendedCameraDistance,
  ];

  const liveStatsTyped: Record<string, ContainerStats> = liveStats;

  return (
    <div
      className={`relative ${heightClassName} w-full overflow-hidden rounded-xl border border-sky-500/25 bg-[#040814]`}
    >
      {/* Controls Overlay */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={showNetworks ? 'default' : 'secondary'}
          onClick={() => setShowNetworks((v) => !v)}
        >
          {showNetworks ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          Network Switches
        </Button>
        <Button
          type="button"
          size="sm"
          variant={showVolumes ? 'warning' : 'secondary'}
          onClick={() => setShowVolumes((v) => !v)}
        >
          {showVolumes ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          Storage Arrays
        </Button>
        <Button
          type="button"
          size="sm"
          variant={cableMode === 'off' ? 'secondary' : 'outline'}
          onClick={cycleCableMode}
        >
          <Cable className="h-3.5 w-3.5" />
          Wires: {cableMode === 'all' ? 'All' : cableMode === 'hover' ? 'Hover Only' : 'Off'}
        </Button>
        {showStandaloneToggle && unassignedContainers.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant={showStandalone ? 'outline' : 'secondary'}
            onClick={() => setShowStandalone((v) => !v)}
          >
            {showStandalone ? 'Standalone Rack: On' : 'Standalone Rack: Off'}
          </Button>
        )}
        <Button type="button" size="sm" variant="secondary" onClick={handleResetCamera}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Camera
        </Button>
      </div>

      {/* Hardware Legend */}
      <div className="absolute bottom-3 left-3 z-10 hidden flex-wrap items-center gap-3 rounded-lg border border-sky-500/20 bg-slate-950/80 px-3 py-2 text-xs text-slate-300 backdrop-blur-md sm:flex">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Server Healthy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> CPU Bar
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" /> Network Switch &amp; Wire
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Volume Storage &amp; Wire
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" /> Unhealthy
        </span>
        <span className="text-slate-500">Drag: Orbit • Scroll: Zoom • Right-drag: Pan</span>
      </div>

      {/* Hover Inspector HUD */}
      {hoveredItem && (
        <div className="pointer-events-none absolute right-3 top-3 z-10 w-80 rounded-xl border border-sky-400/40 bg-slate-950/92 p-4 text-xs shadow-2xl backdrop-blur-xl">
          {hoveredItem.kind === 'rack' && (
            <>
              <div className="flex items-center justify-between">
                <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  {hoveredItem.rack.isStandalone ? 'Standalone Rack' : 'Compose Server Rack'}
                </span>
                <span className="font-mono text-slate-300">{hoveredItem.rack.status}</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-white">
                {hoveredItem.rack.name}
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-800 pt-2 font-mono">
                <div>
                  <div className="text-[10px] text-slate-500">Servers</div>
                  <div className="text-emerald-300">
                    {hoveredItem.rack.runningCount}/{hoveredItem.rack.containerCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">CPU</div>
                  <div className="text-sky-300">
                    {formatPercent(hoveredItem.rack.cpuPercent)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">RAM</div>
                  <div className="text-amber-300">
                    {formatBytes(hoveredItem.rack.memoryUsageBytes)}
                  </div>
                </div>
              </div>
              {!hoveredItem.rack.isStandalone && (
                <div className="mt-2 text-[11px] text-sky-400">
                  Click rack header to open stack details →
                </div>
              )}
            </>
          )}

          {hoveredItem.kind === 'server' && (
            <>
              <div className="flex items-center justify-between">
                <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  Server Blade (Container)
                </span>
                <span className="font-mono text-emerald-300">
                  {hoveredItem.container.state}
                </span>
              </div>
              <div className="mt-2 truncate text-sm font-semibold text-white">
                {hoveredItem.container.name}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                {hoveredItem.container.image}:{hoveredItem.container.imageTag}
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2 font-mono">
                <div>
                  <span className="text-slate-500">CPU:</span>{' '}
                  <span className="text-sky-300">
                    {formatPercent(hoveredItem.stats?.cpuPercent)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">RAM:</span>{' '}
                  <span className="text-amber-300">
                    {formatBytes(hoveredItem.stats?.memoryUsageBytes)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">NICs:</span>{' '}
                  <span className="text-cyan-300">
                    {hoveredItem.container.networks.length}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Health:</span>{' '}
                  <span className="text-slate-200">{hoveredItem.container.health}</span>
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-400">
                Rack: <span className="text-slate-200">{hoveredItem.rackName}</span> • Mounts:{' '}
                <span className="text-amber-300">{hoveredItem.container.mounts.length}</span>
              </div>
              <div className="mt-1.5 text-[11px] text-sky-400">
                Click server blade to inspect container →
              </div>
            </>
          )}

          {hoveredItem.kind === 'network' && (
            <>
              <div className="flex items-center justify-between">
                <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  Network Switch
                </span>
                <span className="font-mono text-slate-300">{hoveredItem.network.driver}</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-cyan-200">
                {hoveredItem.network.name}
              </div>
              <div className="mt-2 space-y-1 border-t border-slate-800 pt-2 font-mono text-[11px] text-slate-300">
                <div>Subnet: {hoveredItem.network.subnet ?? '—'}</div>
                <div>Gateway: {hoveredItem.network.gateway ?? '—'}</div>
                <div>Connected servers: {hoveredItem.connectedCount}</div>
              </div>
              <div className="mt-2 text-[11px] text-cyan-400">
                Click switch to inspect network topology →
              </div>
            </>
          )}

          {hoveredItem.kind === 'volume' && (
            <>
              <div className="flex items-center justify-between">
                <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Volume Storage Array
                </span>
                <span className="font-mono text-slate-300">{hoveredItem.volume.driver}</span>
              </div>
              <div className="mt-2 truncate text-sm font-semibold text-amber-200">
                {hoveredItem.volume.name}
              </div>
              <div className="mt-2 space-y-1 border-t border-slate-800 pt-2 font-mono text-[11px] text-slate-300">
                <div className="truncate">Path: {hoveredItem.volume.mountpoint}</div>
                <div>Mounted by: {hoveredItem.connectedCount} server(s)</div>
              </div>
              <div className="mt-2 text-[11px] text-amber-400">
                Click storage array to inspect volume →
              </div>
            </>
          )}
        </div>
      )}

      <RackWebGLErrorBoundary
        fallback={
          fallback ?? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-slate-400">
              WebGL is unavailable in this browser. Switch to Card View to browse stacks.
            </div>
          )
        }
      >
        <Canvas
          shadows
          camera={{ position: defaultCameraPos, fov: 44 }}
          dpr={[1, 2]}
          gl={{ antialias: true }}
        >
          <color attach="background" args={['#040814']} />
          <fog attach="fog" args={['#040814', 28, 72]} />

          {/* Studio / Data Center Lighting */}
          <ambientLight intensity={0.62} />
          <hemisphereLight args={['#7dd3fc', '#0b1120', 0.55]} />
          <directionalLight
            position={[14, 22, 16]}
            intensity={1.35}
            color="#e0f2fe"
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <pointLight position={[-10, 6, 8]} intensity={0.9} color="#22d3ee" distance={26} />
          <pointLight position={[10, 6, 8]} intensity={0.8} color="#facc15" distance={24} />

          {/* Data center raised floor grid */}
          <Grid
            position={[0, 0, 0]}
            args={[64, 64]}
            cellSize={1.5}
            cellThickness={0.5}
            cellColor="#132642"
            sectionSize={6}
            sectionThickness={1}
            sectionColor="#0ea5e9"
            fadeDistance={50}
            infiniteGrid
          />

          {/* Server Racks (one cabinet per Compose stack + optional Standalone rack) */}
          {layout.racks.map((rack) => (
            <ServerRackCabinet
              key={rack.id}
              rack={rack}
              liveStatsMap={liveStatsTyped}
              hoveredServerId={hoveredServerId}
              onHover={setHoveredItem}
              onSelectStack={handleSelectStack}
              onSelectContainer={handleSelectContainer}
            />
          ))}

          {/* Separate Network Switch Devices (left wing) */}
          {showNetworks &&
            layout.networkDevices.map((dev) => (
              <NetworkSwitchDevice
                key={dev.id}
                device={dev}
                highlighted={
                  hoveredDeviceId === dev.id ||
                  (hoveredServerId !== null && dev.connectedContainerIds.includes(hoveredServerId))
                }
                onHover={setHoveredItem}
                onSelectNetwork={handleSelectNetwork}
              />
            ))}

          {/* Separate Volume / NAS Storage Devices (right wing) */}
          {showVolumes &&
            layout.volumeDevices.map((dev) => (
              <VolumeStorageDevice
                key={dev.id}
                device={dev}
                highlighted={
                  hoveredDeviceId === dev.id ||
                  (hoveredServerId !== null && dev.connectedContainerIds.includes(hoveredServerId))
                }
                onHover={setHoveredItem}
                onSelectVolume={handleSelectVolume}
              />
            ))}

          {/* Wires / Patch Cables connecting Servers <-> Network Switches & Storage Arrays */}
          {cableMode !== 'off' &&
            layout.cables.map((cable) => {
              if (cable.kind === 'network' && !showNetworks) return null;
              if (cable.kind === 'volume' && !showVolumes) return null;

              const matchesHover =
                (hoveredServerId !== null && cable.containerId === hoveredServerId) ||
                (hoveredDeviceId !== null && cable.deviceId === hoveredDeviceId) ||
                (hoveredRackServerIds !== null && hoveredRackServerIds.has(cable.containerId));

              if (cableMode === 'hover' && !matchesHover) {
                return null;
              }

              return (
                <PatchCable3D
                  key={cable.id}
                  cable={cable}
                  isHighlighted={matchesHover}
                  isDimmed={hasAnyHover && !matchesHover}
                />
              );
            })}

          <OrbitControls
            ref={controlsRef}
            target={layout.boundsCenter}
            enableDamping
            dampingFactor={0.07}
            minDistance={6}
            maxDistance={52}
            maxPolarAngle={Math.PI / 2.02}
          />
        </Canvas>
      </RackWebGLErrorBoundary>
    </div>
  );
}
