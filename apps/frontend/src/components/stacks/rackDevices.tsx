import * as React from 'react';
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  ContainerStats,
  ContainerSummary,
  NetworkSummary,
  VolumeSummary,
} from '@docker-universe/shared';
import {
  NAS_DEPTH,
  NAS_HEIGHT,
  NAS_WIDTH,
  RACK_BASE_HEIGHT,
  RACK_DEPTH,
  RACK_TOP_HEIGHT,
  RACK_WIDTH,
  SERVER_DEPTH,
  SERVER_HEIGHT,
  SERVER_WIDTH,
  SWITCH_DEPTH,
  SWITCH_HEIGHT,
  SWITCH_WIDTH,
  type CableConnection,
  type NetworkDeviceLayout,
  type RackLayout,
  type ServerSlotLayout,
  type VolumeDeviceLayout,
} from './rackLayout';

export type RackHoveredItem =
  | { kind: 'rack'; rack: RackLayout }
  | { kind: 'server'; container: ContainerSummary; stats: ContainerStats | null; rackName: string }
  | { kind: 'network'; network: NetworkSummary; connectedCount: number }
  | { kind: 'volume'; volume: VolumeSummary; connectedCount: number };

function getHealthLedColor(container: ContainerSummary): string {
  if (container.health === 'unhealthy') return '#fb7185';
  if (container.state === 'running') return '#34d399';
  if (container.state === 'paused' || container.state === 'restarting') return '#facc15';
  return '#475569';
}

function getCpuBarColor(cpuPercent: number): string {
  if (cpuPercent >= 75) return '#fb7185';
  if (cpuPercent >= 45) return '#facc15';
  return '#38bdf8';
}

function CoolingFan({
  position,
  spinning,
  speedFactor,
}: {
  position: [number, number, number];
  spinning: boolean;
  speedFactor: number;
}): React.ReactElement {
  const rotorRef = React.useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (rotorRef.current && spinning) {
      rotorRef.current.rotation.z -= delta * (2.5 + speedFactor * 6);
    }
  });

  return (
    <group position={position}>
      {/* Recessed fan housing ring facing +Z */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.17, 0.17, 0.03, 18]} />
        <meshStandardMaterial color="#020617" roughness={0.9} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0, 0.016]}>
        <torusGeometry args={[0.17, 0.014, 8, 20]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
      </mesh>
      {/* Spinning rotor blades in XY plane facing +Z */}
      <group ref={rotorRef} position={[0, 0, 0.018]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.02, 10]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]}>
            <boxGeometry args={[0.28, 0.045, 0.012]} />
            <meshStandardMaterial color="#64748b" metalness={0.6} roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function ServerBlade3D({
  slot,
  liveStats,
  highlighted,
  onHover,
  onSelectContainer,
}: {
  slot: ServerSlotLayout;
  liveStats: ContainerStats | null;
  highlighted: boolean;
  onHover: (item: RackHoveredItem | null) => void;
  onSelectContainer: (containerId: string) => void;
}): React.ReactElement {
  const { container, localPosition, volumeNames } = slot;
  const stats = liveStats ?? container.stats;
  const isRunning = container.state === 'running';
  const cpuPct = Math.min(100, Math.max(0, stats?.cpuPercent ?? 0));
  const memPct = Math.min(100, Math.max(0, stats?.memoryPercent ?? 0));

  const ledRef = React.useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (!ledRef.current) return;
    if (isRunning || container.health === 'unhealthy') {
      const freq = container.health === 'unhealthy' ? 6 : 2.1;
      ledRef.current.opacity = 0.55 + Math.sin(clock.elapsedTime * freq + slot.slotIndex) * 0.45;
    } else {
      ledRef.current.opacity = 0.35;
    }
  });

  const healthColor = getHealthLedColor(container);
  const cpuColor = getCpuBarColor(cpuPct);
  const frontZ = SERVER_DEPTH / 2;

  const shortLabel =
    (container.composeService || container.name).length > 18
      ? `${(container.composeService || container.name).slice(0, 16)}…`
      : container.composeService || container.name;

  // Determine number of active drive bays & NIC sockets
  const driveBays = 3;
  const activeDriveBays = Math.min(driveBays, Math.max(volumeNames.length > 0 ? 1 : 0, volumeNames.length));
  const nicPorts = Math.min(4, Math.max(1, container.networks.length));

  const cpuBarMaxWidth = 0.92;
  const cpuBarWidth = Math.max(0.05, (cpuPct / 100) * cpuBarMaxWidth);
  const memBarWidth = Math.max(0.05, (memPct / 100) * cpuBarMaxWidth);

  return (
    <group
      position={localPosition}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover({ kind: 'server', container, stats, rackName: slot.rackName });
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelectContainer(container.id);
      }}
    >
      {/* Main anodized server chassis */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[SERVER_WIDTH, SERVER_HEIGHT, SERVER_DEPTH]} />
        <meshStandardMaterial
          color={highlighted ? '#172554' : '#0f172a'}
          emissive={highlighted ? '#0ea5e9' : container.health === 'unhealthy' ? '#881337' : '#000000'}
          emissiveIntensity={highlighted ? 0.32 : container.health === 'unhealthy' ? 0.25 : 0}
          metalness={0.72}
          roughness={0.34}
        />
      </mesh>

      {/* Recessed metallic front bezel frame */}
      <mesh position={[0, 0, frontZ + 0.025]}>
        <boxGeometry args={[SERVER_WIDTH - 0.14, SERVER_HEIGHT - 0.08, 0.05]} />
        <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.28} />
      </mesh>

      {/* Left & Right rack-mount ears with bolt studs */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (SERVER_WIDTH / 2 + 0.09), 0, frontZ + 0.015]}>
          <mesh>
            <boxGeometry args={[0.18, SERVER_HEIGHT - 0.06, 0.06]} />
            <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
          </mesh>
          {[-0.2, 0.2].map((boltY) => (
            <mesh key={boltY} position={[0, boltY, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.02, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Power / Health Status LED */}
      <mesh position={[-SERVER_WIDTH / 2 + 0.24, 0.16, frontZ + 0.058]}>
        <sphereGeometry args={[0.052, 12, 12]} />
        <meshBasicMaterial ref={ledRef} color={healthColor} transparent opacity={0.9} />
      </mesh>

      {/* Dual Front Cooling Fans (spin faster at higher CPU) */}
      <group position={[-1.08, -0.02, frontZ + 0.052]}>
        <CoolingFan position={[-0.2, 0, 0]} spinning={isRunning} speedFactor={cpuPct / 100} />
        <CoolingFan position={[0.2, 0, 0]} spinning={isRunning} speedFactor={cpuPct / 100} />
      </group>

      {/* Center CPU & RAM Telemetry Meters */}
      <group position={[-0.02, 0.05, frontZ + 0.056]}>
        {/* CPU track + fill */}
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[cpuBarMaxWidth, 0.085, 0.02]} />
          <meshStandardMaterial color="#020617" roughness={0.8} />
        </mesh>
        <mesh position={[-(cpuBarMaxWidth - cpuBarWidth) / 2, 0.12, 0.012]}>
          <boxGeometry args={[cpuBarWidth, 0.065, 0.018]} />
          <meshBasicMaterial color={cpuColor} />
        </mesh>
        <Text
          position={[-cpuBarMaxWidth / 2 - 0.13, 0.12, 0.015]}
          fontSize={0.075}
          color="#94a3b8"
          anchorX="right"
          anchorY="middle"
        >
          CPU
        </Text>

        {/* RAM track + fill */}
        <mesh position={[0, -0.03, 0]}>
          <boxGeometry args={[cpuBarMaxWidth, 0.085, 0.02]} />
          <meshStandardMaterial color="#020617" roughness={0.8} />
        </mesh>
        <mesh position={[-(cpuBarMaxWidth - memBarWidth) / 2, -0.03, 0.012]}>
          <boxGeometry args={[memBarWidth, 0.065, 0.018]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
        <Text
          position={[-cpuBarMaxWidth / 2 - 0.13, -0.03, 0.015]}
          fontSize={0.075}
          color="#94a3b8"
          anchorX="right"
          anchorY="middle"
        >
          RAM
        </Text>

        {/* Server label printed on bezel */}
        <Text
          position={[0, -0.22, 0.015]}
          fontSize={0.115}
          color="#e2e8f0"
          anchorX="center"
          anchorY="middle"
        >
          {shortLabel}
        </Text>
      </group>

      {/* Right Front: Hot-Swap Drive Bay Cages (amber highlight when volumes mounted) */}
      <group position={[1.08, -0.02, frontZ + 0.055]}>
        {Array.from({ length: driveBays }).map((_, idx) => {
          const active = idx < activeDriveBays;
          const bx = (idx - 1) * 0.29;
          return (
            <group key={idx} position={[bx, 0, 0]}>
              <mesh>
                <boxGeometry args={[0.24, 0.48, 0.04]} />
                <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.4} />
              </mesh>
              <mesh position={[0, -0.14, 0.024]}>
                <boxGeometry args={[0.18, 0.04, 0.02]} />
                <meshBasicMaterial color={active ? '#facc15' : '#334155'} />
              </mesh>
              <mesh position={[0.06, 0.16, 0.026]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshBasicMaterial color={active && isRunning ? '#facc15' : '#1e293b'} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Left Side Edge: RJ45 NIC Sockets (wire anchor side for Networks) */}
      <group position={[-SERVER_WIDTH / 2 - 0.04, -0.05, SERVER_DEPTH * 0.22]}>
        {Array.from({ length: nicPorts }).map((_, idx) => (
          <mesh key={idx} position={[0, (idx - (nicPorts - 1) / 2) * 0.13, 0]}>
            <boxGeometry args={[0.09, 0.09, 0.14]} />
            <meshBasicMaterial color="#22d3ee" />
          </mesh>
        ))}
      </group>

      {/* Right Side Edge: SAS / Volume Storage Ports (wire anchor side for Volumes) */}
      {volumeNames.length > 0 && (
        <group position={[SERVER_WIDTH / 2 + 0.04, -0.05, SERVER_DEPTH * 0.22]}>
          {volumeNames.slice(0, 3).map((vName, idx) => (
            <mesh key={vName} position={[0, (idx - 0.5) * 0.13, 0]}>
              <boxGeometry args={[0.09, 0.09, 0.14]} />
              <meshBasicMaterial color="#facc15" />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

export function ServerRackCabinet({
  rack,
  liveStatsMap,
  hoveredServerId,
  onHover,
  onSelectStack,
  onSelectContainer,
}: {
  rack: RackLayout;
  liveStatsMap: Record<string, ContainerStats>;
  hoveredServerId: string | null;
  onHover: (item: RackHoveredItem | null) => void;
  onSelectStack: (stackName: string) => void;
  onSelectContainer: (containerId: string) => void;
}): React.ReactElement {
  const accentColor = rack.isStandalone
    ? '#facc15'
    : rack.status === 'unhealthy'
      ? '#fb7185'
      : rack.status === 'degraded'
        ? '#facc15'
        : '#38bdf8';

  const halfW = RACK_WIDTH / 2;
  const halfD = RACK_DEPTH / 2;

  return (
    <group position={rack.position}>
      {/* Floor shadow / plinth base */}
      <mesh position={[0, RACK_BASE_HEIGHT / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[RACK_WIDTH + 0.2, RACK_BASE_HEIGHT, RACK_DEPTH + 0.2]} />
        <meshStandardMaterial color="#0b1120" metalness={0.8} roughness={0.35} />
      </mesh>
      {/* Plinth glowing accent rim */}
      <mesh position={[0, RACK_BASE_HEIGHT + 0.015, halfD + 0.08]}>
        <boxGeometry args={[RACK_WIDTH - 0.2, 0.04, 0.05]} />
        <meshBasicMaterial color={accentColor} />
      </mesh>

      {/* Four Vertical Steel Rack Posts */}
      {[
        [-halfW + 0.09, -halfD + 0.09],
        [halfW - 0.09, -halfD + 0.09],
        [-halfW + 0.09, halfD - 0.09],
        [halfW - 0.09, halfD - 0.09],
      ].map(([px, pz], idx) => (
        <mesh key={idx} position={[px, rack.height / 2, pz]} castShadow>
          <boxGeometry args={[0.16, rack.height, 0.16]} />
          <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}

      {/* Subtle tinted side glass panels so internal components stay crisp */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (halfW - 0.02), rack.height / 2, 0]}>
          <boxGeometry args={[0.02, rack.height - RACK_BASE_HEIGHT - RACK_TOP_HEIGHT, RACK_DEPTH - 0.3]} />
          <meshStandardMaterial
            color="#0ea5e9"
            transparent
            opacity={0.05}
            roughness={0.15}
            metalness={0.3}
          />
        </mesh>
      ))}

      {/* Rear Cable Perforated Spine */}
      <mesh position={[0, rack.height / 2, -halfD + 0.05]}>
        <boxGeometry args={[RACK_WIDTH - 0.35, rack.height - RACK_BASE_HEIGHT - RACK_TOP_HEIGHT, 0.04]} />
        <meshStandardMaterial color="#090f1d" metalness={0.6} roughness={0.65} />
      </mesh>

      {/* Top Canopy Header Unit */}
      <group
        position={[0, rack.height - RACK_TOP_HEIGHT / 2, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = rack.isStandalone ? 'auto' : 'pointer';
          onHover({ kind: 'rack', rack });
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHover(null);
        }}
        onClick={(e) => {
          if (rack.isStandalone) return;
          e.stopPropagation();
          onSelectStack(rack.name);
        }}
      >
        <mesh castShadow>
          <boxGeometry args={[RACK_WIDTH + 0.16, RACK_TOP_HEIGHT, RACK_DEPTH + 0.16]} />
          <meshStandardMaterial color="#111827" metalness={0.82} roughness={0.28} />
        </mesh>
        {/* Top Glowing Status Strip */}
        <mesh position={[0, 0, halfD + 0.095]}>
          <boxGeometry args={[RACK_WIDTH - 0.3, 0.08, 0.04]} />
          <meshBasicMaterial color={accentColor} />
        </mesh>
      </group>

      {/* Stack Rack Nameplate Banner */}
      <Billboard position={[0, rack.height + 0.72, 0]}>
        <Text
          fontSize={0.36}
          color={rack.isStandalone ? '#fde047' : '#7dd3fc'}
          anchorX="center"
          anchorY="bottom"
          onClick={(e) => {
            if (rack.isStandalone) return;
            e.stopPropagation();
            onSelectStack(rack.name);
          }}
        >
          {rack.isStandalone ? 'STANDALONE RACK' : rack.name.toUpperCase()}
        </Text>
        <Text
          position={[0, -0.1, 0]}
          fontSize={0.2}
          color="#94a3b8"
          anchorX="center"
          anchorY="top"
        >
          {`${rack.runningCount}/${rack.containerCount} up • ${rack.cpuPercent.toFixed(1)}% CPU`}
        </Text>
      </Billboard>

      {/* Stacked Server Blades (one per container) */}
      {rack.servers.map((slot) => (
        <ServerBlade3D
          key={slot.container.id}
          slot={slot}
          liveStats={liveStatsMap[slot.container.id] ?? null}
          highlighted={hoveredServerId === slot.container.id}
          onHover={onHover}
          onSelectContainer={onSelectContainer}
        />
      ))}
    </group>
  );
}

export function NetworkSwitchDevice({
  device,
  highlighted,
  onHover,
  onSelectNetwork,
}: {
  device: NetworkDeviceLayout;
  highlighted: boolean;
  onHover: (item: RackHoveredItem | null) => void;
  onSelectNetwork: (networkId: string) => void;
}): React.ReactElement {
  const { network, position, rotationY, connectedContainerIds } = device;
  const accent = network.internal ? '#a78bfa' : '#22d3ee';
  const portCount = 8;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover({
          kind: 'network',
          network,
          connectedCount: connectedContainerIds.length,
        });
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelectNetwork(network.id);
      }}
    >
      {/* Stand pedestal legs down to floor (y=0) */}
      {[-0.95, 0.95].map((lx) => (
        <mesh key={lx} position={[lx, -position[1] / 2 - SWITCH_HEIGHT / 4, 0]}>
          <boxGeometry args={[0.14, position[1] - SWITCH_HEIGHT / 2, 0.5]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, -position[1] + 0.05, 0]}>
        <boxGeometry args={[2.5, 0.1, 1.0]} />
        <meshStandardMaterial color="#0b1120" metalness={0.75} roughness={0.4} />
      </mesh>

      {/* Switch 1U Chassis */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[SWITCH_WIDTH, SWITCH_HEIGHT, SWITCH_DEPTH]} />
        <meshStandardMaterial
          color={highlighted ? '#164e63' : '#0f172a'}
          emissive={accent}
          emissiveIntensity={highlighted ? 0.35 : 0.08}
          metalness={0.78}
          roughness={0.3}
        />
      </mesh>

      {/* Accent Bezel Trim */}
      <mesh position={[0, SWITCH_HEIGHT / 2 - 0.04, SWITCH_DEPTH / 2 + 0.015]}>
        <boxGeometry args={[SWITCH_WIDTH - 0.12, 0.06, 0.03]} />
        <meshBasicMaterial color={accent} />
      </mesh>

      {/* Front RJ45 / SFP+ Port Bank */}
      {Array.from({ length: portCount }).map((_, idx) => {
        const px = -1.0 + idx * 0.285;
        const active = idx < Math.max(1, connectedContainerIds.length);
        return (
          <group key={idx} position={[px, -0.06, SWITCH_DEPTH / 2 + 0.02]}>
            <mesh>
              <boxGeometry args={[0.18, 0.18, 0.05]} />
              <meshStandardMaterial color="#020617" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.14, 0.01]}>
              <sphereGeometry args={[0.026, 8, 8]} />
              <meshBasicMaterial color={active ? accent : '#334155'} />
            </mesh>
          </group>
        );
      })}

      {/* Right patch side socket */}
      <mesh position={[SWITCH_WIDTH / 2 + 0.02, 0.08, 0]}>
        <boxGeometry args={[0.08, 0.22, 0.45]} />
        <meshBasicMaterial color={accent} />
      </mesh>

      <Billboard position={[0, 0.9, 0]}>
        <Text fontSize={0.26} color={accent} anchorX="center" anchorY="bottom">
          {network.name}
        </Text>
        <Text position={[0, -0.06, 0]} fontSize={0.16} color="#94a3b8" anchorX="center" anchorY="top">
          {`SWITCH • ${network.driver}`}
        </Text>
      </Billboard>
    </group>
  );
}

export function VolumeStorageDevice({
  device,
  highlighted,
  onHover,
  onSelectVolume,
}: {
  device: VolumeDeviceLayout;
  highlighted: boolean;
  onHover: (item: RackHoveredItem | null) => void;
  onSelectVolume: (volumeName: string) => void;
}): React.ReactElement {
  const { volume, position, rotationY, connectedContainerIds } = device;
  const accent = '#facc15';
  const bayCount = 4;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover({
          kind: 'volume',
          volume,
          connectedCount: connectedContainerIds.length,
        });
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelectVolume(volume.name);
      }}
    >
      {/* NAS Enclosure Body */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[NAS_WIDTH, NAS_HEIGHT, NAS_DEPTH]} />
        <meshStandardMaterial
          color={highlighted ? '#422006' : '#0f172a'}
          emissive={accent}
          emissiveIntensity={highlighted ? 0.28 : 0.05}
          metalness={0.75}
          roughness={0.32}
        />
      </mesh>

      {/* Top Amber Status Bar */}
      <mesh position={[0, NAS_HEIGHT / 2 - 0.06, NAS_DEPTH / 2 + 0.02]}>
        <boxGeometry args={[NAS_WIDTH - 0.16, 0.065, 0.04]} />
        <meshBasicMaterial color={accent} />
      </mesh>

      {/* Vertical Hot-Swap HDD / NVMe Drive Bay Sleds */}
      {Array.from({ length: bayCount }).map((_, idx) => {
        const y = -0.5 + idx * 0.34;
        const active = idx < Math.max(1, connectedContainerIds.length);
        return (
          <group key={idx} position={[0, y, NAS_DEPTH / 2 + 0.022]}>
            <mesh>
              <boxGeometry args={[NAS_WIDTH - 0.28, 0.26, 0.05]} />
              <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
            </mesh>
            {/* Drive handle latch */}
            <mesh position={[-0.1, 0, 0.032]}>
              <boxGeometry args={[0.78, 0.04, 0.02]} />
              <meshBasicMaterial color={active ? accent : '#475569'} />
            </mesh>
            {/* I/O Activity LED */}
            <mesh position={[0.52, 0, 0.034]}>
              <sphereGeometry args={[0.032, 8, 8]} />
              <meshBasicMaterial color={active ? '#34d399' : '#334155'} />
            </mesh>
          </group>
        );
      })}

      {/* Left Side SAS Connector Block */}
      <mesh position={[-NAS_WIDTH / 2 - 0.02, 0.25, -0.1]}>
        <boxGeometry args={[0.08, 0.28, 0.42]} />
        <meshBasicMaterial color={accent} />
      </mesh>

      <Billboard position={[0, NAS_HEIGHT / 2 + 0.52, 0]}>
        <Text fontSize={0.23} color="#fde047" anchorX="center" anchorY="bottom">
          {volume.name.length > 20 ? `${volume.name.slice(0, 18)}…` : volume.name}
        </Text>
        <Text position={[0, -0.06, 0]} fontSize={0.15} color="#94a3b8" anchorX="center" anchorY="top">
          {`STORAGE • ${volume.driver}`}
        </Text>
      </Billboard>
    </group>
  );
}

export function PatchCable3D({
  cable,
  isHighlighted,
  isDimmed,
}: {
  cable: CableConnection;
  isHighlighted: boolean;
  isDimmed: boolean;
}): React.ReactElement {
  const geometry = React.useMemo(() => {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(...cable.from),
      new THREE.Vector3(...cable.control1),
      new THREE.Vector3(...cable.control2),
      new THREE.Vector3(...cable.to),
    );
    return new THREE.TubeGeometry(curve, 28, isHighlighted ? 0.048 : 0.032, 8, false);
  }, [cable, isHighlighted]);

  React.useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const opacity = isDimmed ? 0.14 : isHighlighted ? 0.98 : 0.72;

  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={cable.color}
          emissive={cable.color}
          emissiveIntensity={isHighlighted ? 0.85 : 0.35}
          transparent
          opacity={opacity}
          roughness={0.35}
          metalness={0.4}
        />
      </mesh>
      {/* Connector plugs at both endpoints */}
      <mesh position={cable.from}>
        <sphereGeometry args={[isHighlighted ? 0.08 : 0.06, 8, 8]} />
        <meshBasicMaterial color={cable.color} transparent opacity={opacity} />
      </mesh>
      <mesh position={cable.to}>
        <sphereGeometry args={[isHighlighted ? 0.08 : 0.06, 8, 8]} />
        <meshBasicMaterial color={cable.color} transparent opacity={opacity} />
      </mesh>
    </group>
  );
}
