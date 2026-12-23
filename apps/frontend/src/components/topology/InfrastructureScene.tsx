import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Billboard, Grid, Line, OrbitControls, Text } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { InfrastructureGraph, TopologyNode } from '@docker-universe/shared';
import { formatBytes, formatPercent } from '@docker-universe/shared';
import { Button } from '@/components/ui/Button';
import { Infrastructure2DFallback } from './Infrastructure2DFallback';
import {
  compute3DTopologyLayout,
  type ContainerPlacementMeta,
  type StackBuildingMeta,
} from './layout3d';

interface SceneProps {
  graph: InfrastructureGraph;
  showNetworks: boolean;
  showVolumes: boolean;
  showStopped: boolean;
  onHoverNode: (node: TopologyNode | null) => void;
  onSelectNode: (node: TopologyNode) => void;
  controlsRef: React.RefObject<OrbitControlsImpl>;
}

const noopRaycast = (): void => undefined;

function getContainerColor(node: TopologyNode): string {
  if (node.health === 'unhealthy') return '#fb7185';
  if (node.status === 'running') return '#38bdf8';
  if (node.status === 'paused' || node.status === 'restarting') return '#facc15';
  return '#475569';
}

function getStackAccentColor(node: TopologyNode): string {
  if (node.status === 'unhealthy') return '#fb7185';
  if (node.status === 'degraded') return '#facc15';
  return '#38bdf8';
}

/**
 * Central Command Citadel representing the Docker Host Engine.
 */
function HostCitadel3D({
  node,
  position,
  onHover,
}: {
  node: TopologyNode;
  position: [number, number, number];
  onHover: (n: TopologyNode | null) => void;
}): React.ReactElement {
  const ringRef = React.useRef<THREE.Mesh>(null);
  const coreRef = React.useRef<THREE.Mesh>(null);

  useFrame(({ clock }, delta) => {
    if (ringRef.current) {
      ringRef.current.rotation.z -= delta * 0.35;
    }
    if (coreRef.current) {
      const pulse = 0.7 + Math.sin(clock.elapsedTime * 2) * 0.25;
      const mat = coreRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = pulse;
    }
  });

  const buttressAngles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];

  return (
    <group
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(node);
      }}
      onPointerOut={() => onHover(null)}
    >
      {/* Stepped Octagonal Plaza */}
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[2.9, 3.25, 0.28, 8]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.75} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[2.3, 2.55, 0.2, 8]} />
        <meshStandardMaterial
          color="#1e293b"
          emissive="#0284c7"
          emissiveIntensity={0.22}
          roughness={0.35}
          metalness={0.8}
        />
      </mesh>

      {/* Lower Tower Tier */}
      <mesh position={[0, 1.55, 0]}>
        <cylinderGeometry args={[1.45, 1.7, 2.2, 8]} />
        <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.85} />
      </mesh>
      {/* Mid Tower Tier */}
      <mesh position={[0, 3.35, 0]}>
        <cylinderGeometry args={[1.05, 1.25, 1.5, 8]} />
        <meshStandardMaterial color="#172554" roughness={0.25} metalness={0.85} />
      </mesh>
      {/* Upper Crown Tier */}
      <mesh position={[0, 4.55, 0]}>
        <cylinderGeometry args={[0.68, 0.85, 0.95, 8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.2} metalness={0.9} />
      </mesh>

      {/* Luminous Energy Core Bands */}
      {[1.1, 1.85, 2.55, 3.3, 4.15].map((y, idx) => (
        <mesh key={y} ref={idx === 2 ? coreRef : undefined} position={[0, y, 0]}>
          <cylinderGeometry args={[1.48 - idx * 0.17, 1.48 - idx * 0.17, 0.12, 8]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={0.85}
            roughness={0.2}
          />
        </mesh>
      ))}

      {/* 4 Structural Corner Buttresses */}
      {buttressAngles.map((angle) => {
        const dist = 1.65;
        return (
          <mesh
            key={angle}
            position={[Math.cos(angle) * dist, 2.2, Math.sin(angle) * dist]}
            rotation={[0, -angle, 0]}
          >
            <boxGeometry args={[0.24, 3.8, 0.24]} />
            <meshStandardMaterial color="#334155" roughness={0.35} metalness={0.85} />
          </mesh>
        );
      })}

      {/* Rotating Telemetry Ring */}
      <mesh ref={ringRef} position={[0, 5.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.35, 0.05, 12, 48]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.85} />
      </mesh>

      {/* Command Spire & Beacon */}
      <mesh position={[0, 5.8, 0]}>
        <cylinderGeometry args={[0.04, 0.14, 1.6, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 6.65, 0]}>
        <sphereGeometry args={[0.14, 16, 16]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
      </mesh>

      <Billboard position={[0, 7.25, 0]}>
        <Text fontSize={0.42} color="#f8fafc" anchorX="center" anchorY="bottom">
          {node.label}
        </Text>
      </Billboard>
    </group>
  );
}

/**
 * Multi-story architectural skyscraper representing a Docker Compose stack.
 * Container nodes inside the stack are rendered as its illuminated floors.
 */
function StackBuilding3D({
  node,
  position,
  meta,
  onHover,
  onSelect,
}: {
  node: TopologyNode;
  position: [number, number, number];
  meta: StackBuildingMeta;
  onHover: (n: TopologyNode | null) => void;
  onSelect: (n: TopologyNode) => void;
}): React.ReactElement {
  const beaconRef = React.useRef<THREE.Mesh>(null);
  const color = getStackAccentColor(node);
  const { footprint, buildingHeight, floorStep, visibleContainerCount, perFloor } = meta;

  const floorCount = Math.max(1, Math.ceil(visibleContainerCount / perFloor));
  const colOffset = footprint * 0.44;
  const cornerCoords: Array<[number, number]> = [
    [-colOffset, -colOffset],
    [colOffset, -colOffset],
    [-colOffset, colOffset],
    [colOffset, colOffset],
  ];

  useFrame(({ clock }) => {
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.0 + Math.sin(clock.elapsedTime * 3 + position[0]) * 0.6;
    }
  });

  const handleOver = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHover(node);
  };

  const handleOut = () => {
    document.body.style.cursor = 'auto';
    onHover(null);
  };

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelect(node);
  };

  return (
    <group position={position}>
      {/* Ground Plaza Foundation */}
      <mesh
        position={[0, 0.08, 0]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <boxGeometry args={[footprint + 0.95, 0.16, footprint + 0.95]} />
        <meshStandardMaterial color="#0b1224" roughness={0.55} metalness={0.7} />
      </mesh>

      {/* Luminous Status Perimeter Trim */}
      <mesh position={[0, 0.17, 0]} raycast={noopRaycast}>
        <boxGeometry args={[footprint + 0.65, 0.04, footprint + 0.65]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.65}
          transparent
          opacity={0.75}
        />
      </mesh>

      {/* Lobby / Podium Base */}
      <mesh
        position={[0, 0.36, 0]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <boxGeometry args={[footprint * 0.9, 0.38, footprint * 0.9]} />
        <meshStandardMaterial color="#162038" roughness={0.35} metalness={0.8} />
      </mesh>

      {/* 4 Structural Corner Skyscraper Columns */}
      {cornerCoords.map(([cx, cz], idx) => (
        <mesh
          key={idx}
          position={[cx, buildingHeight * 0.5, cz]}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
          onClick={handleClick}
        >
          <boxGeometry args={[0.18, buildingHeight, 0.18]} />
          <meshStandardMaterial
            color="#334155"
            emissive={color}
            emissiveIntensity={0.12}
            roughness={0.3}
            metalness={0.88}
          />
        </mesh>
      ))}

      {/* Translucent Glass Curtain Core (non-blocking so inner container floors stay clickable) */}
      <mesh position={[0, buildingHeight * 0.5 + 0.15, 0]} raycast={noopRaycast}>
        <boxGeometry args={[footprint * 0.82, Math.max(0.8, buildingHeight - 0.35), footprint * 0.82]} />
        <meshStandardMaterial
          color="#0ea5e9"
          emissive={color}
          emissiveIntensity={0.08}
          transparent
          opacity={0.12}
          roughness={0.1}
          metalness={0.9}
          depthWrite={false}
        />
      </mesh>

      {/* Architectural Floor Separator Slabs */}
      {Array.from({ length: floorCount + 1 }, (_, i) => {
        const slabY = 0.56 + i * floorStep;
        return (
          <mesh key={i} position={[0, slabY, 0]} raycast={noopRaycast}>
            <boxGeometry args={[footprint * 0.92, 0.06, footprint * 0.92]} />
            <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.8} />
          </mesh>
        );
      })}

      {/* Rooftop Cornice Deck */}
      <mesh
        position={[0, buildingHeight + 0.08, 0]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <boxGeometry args={[footprint * 0.96, 0.16, footprint * 0.96]} />
        <meshStandardMaterial
          color="#0f172a"
          emissive={color}
          emissiveIntensity={0.28}
          roughness={0.3}
          metalness={0.85}
        />
      </mesh>

      {/* Rooftop Mechanical Penthouse */}
      <mesh
        position={[-footprint * 0.12, buildingHeight + 0.36, -footprint * 0.12]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <boxGeometry args={[footprint * 0.44, 0.42, footprint * 0.44]} />
        <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.8} />
      </mesh>

      {/* Rooftop Spire & Pulsing Status Beacon */}
      <mesh position={[footprint * 0.18, buildingHeight + 0.62, footprint * 0.18]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.025, 0.06, 0.95, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh
        ref={beaconRef}
        position={[footprint * 0.18, buildingHeight + 1.12, footprint * 0.18]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <sphereGeometry args={[0.11, 12, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />
      </mesh>

      {/* Floating Stack Name Sign */}
      <Billboard position={[0, buildingHeight + 1.55, 0]}>
        <Text fontSize={0.34} color="#e0f2fe" anchorX="center" anchorY="bottom">
          {node.label}
        </Text>
        <Text position={[0, -0.26, 0]} fontSize={0.18} color={color} anchorX="center" anchorY="top">
          {`${node.containerCount ?? visibleContainerCount} services`}
        </Text>
      </Billboard>
    </group>
  );
}

/**
 * Container node rendered either as an illuminated architectural floor inside a Stack
 * skyscraper or as a standalone low-rise edge server building.
 */
function ContainerNode3D({
  node,
  position,
  meta,
  onHover,
  onSelect,
}: {
  node: TopologyNode;
  position: [number, number, number];
  meta: ContainerPlacementMeta;
  onHover: (n: TopologyNode | null) => void;
  onSelect: (n: TopologyNode) => void;
}): React.ReactElement {
  const windowRef = React.useRef<THREE.Mesh>(null);
  const color = getContainerColor(node);
  const isRunning = node.status === 'running';
  const isActive = isRunning || node.status === 'paused' || node.status === 'restarting';
  const cpuLoad = Math.min(1, (node.cpuPercent ?? 0) / 100);

  useFrame(({ clock }) => {
    if (windowRef.current && isActive) {
      const baseIntensity = 0.55 + cpuLoad * 0.8;
      const pulse = Math.sin(clock.elapsedTime * 2.5 + position[1] * 1.4) * 0.18;
      const mat = windowRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = baseIntensity + pulse;
    }
  });

  const handleOver = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHover(node);
  };

  const handleOut = () => {
    document.body.style.cursor = 'auto';
    onHover(null);
  };

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelect(node);
  };

  if (meta.inStack) {
    const { width, depth, height } = meta;
    return (
      <group position={position}>
        {/* Architectural Floor Block */}
        <mesh onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleClick}>
          <boxGeometry args={[width, height, depth]} />
          <meshStandardMaterial
            color={isActive ? '#0f172a' : '#111827'}
            roughness={0.28}
            metalness={0.78}
          />
        </mesh>

        {/* Illuminated Perimeter Window Strip */}
        <mesh ref={windowRef} raycast={noopRaycast}>
          <boxGeometry args={[width + 0.03, height * 0.36, depth + 0.03]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={isActive ? 0.65 : 0.08}
            roughness={0.18}
            metalness={0.4}
          />
        </mesh>

        {/* Subtle Upper Accent Trim */}
        <mesh position={[0, height * 0.32, 0]} raycast={noopRaycast}>
          <boxGeometry args={[width + 0.02, 0.04, depth + 0.02]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={isActive ? 0.4 : 0.05}
          />
        </mesh>

        <Billboard position={[width * 0.68 + 0.45, 0, 0]}>
          <Text fontSize={0.16} color={isActive ? '#e2e8f0' : '#64748b'} anchorX="left" anchorY="middle">
            {node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label}
          </Text>
        </Billboard>
      </group>
    );
  }

  // Standalone Edge Server Building (grounded at y = 0)
  return (
    <group position={position}>
      {/* Concrete Pad */}
      <mesh
        position={[0, 0.07, 0]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <boxGeometry args={[1.65, 0.14, 1.65]} />
        <meshStandardMaterial color="#0b1224" roughness={0.55} metalness={0.7} />
      </mesh>

      {/* Main Server Pod Body */}
      <mesh
        position={[0, 0.78, 0]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <boxGeometry args={[meta.width, meta.height, meta.depth]} />
        <meshStandardMaterial color="#111c33" roughness={0.28} metalness={0.8} />
      </mesh>

      {/* Dual Server Window Bands */}
      {[0.55, 1.05].map((wy, idx) => (
        <mesh
          key={wy}
          ref={idx === 1 ? windowRef : undefined}
          position={[0, wy, 0]}
          raycast={noopRaycast}
        >
          <boxGeometry args={[meta.width + 0.03, 0.18, meta.depth + 0.03]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={isActive ? 0.65 : 0.08}
            roughness={0.2}
          />
        </mesh>
      ))}

      {/* Roof Parapet & Mini Antenna */}
      <mesh position={[0, 1.48, 0]} raycast={noopRaycast}>
        <boxGeometry args={[meta.width + 0.08, 0.08, meta.depth + 0.08]} />
        <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0.3, 1.75, 0.3]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.02, 0.035, 0.5, 6]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>

      <Billboard position={[0, 2.25, 0]}>
        <Text fontSize={0.21} color="#e2e8f0" anchorX="center" anchorY="bottom">
          {node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label}
        </Text>
      </Billboard>
    </group>
  );
}

function NetworkNode3D({
  node,
  position,
  onHover,
  onSelect,
}: {
  node: TopologyNode;
  position: [number, number, number];
  onHover: (n: TopologyNode | null) => void;
  onSelect: (n: TopologyNode) => void;
}): React.ReactElement {
  return (
    <group position={position}>
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHover(node);
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHover(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(node);
        }}
      >
        <octahedronGeometry args={[0.52, 0]} />
        <meshStandardMaterial
          color="#22d3ee"
          emissive="#0891b2"
          emissiveIntensity={0.65}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} raycast={noopRaycast}>
        <torusGeometry args={[0.82, 0.035, 8, 32]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.6} />
      </mesh>
      <Billboard position={[0, -0.78, 0]}>
        <Text fontSize={0.21} color="#67e8f9" anchorX="center" anchorY="top">
          {node.label}
        </Text>
      </Billboard>
    </group>
  );
}

/**
 * Grounded 3D Industrial Storage Silo representing a Docker Volume.
 */
function VolumeNode3D({
  node,
  position,
  onHover,
  onSelect,
}: {
  node: TopologyNode;
  position: [number, number, number];
  onHover: (n: TopologyNode | null) => void;
  onSelect: (n: TopologyNode) => void;
}): React.ReactElement {
  const handleOver = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHover(node);
  };

  const handleOut = () => {
    document.body.style.cursor = 'auto';
    onHover(null);
  };

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelect(node);
  };

  return (
    <group position={position}>
      {/* Concrete Silo Pad */}
      <mesh position={[0, 0.06, 0]} onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleClick}>
        <cylinderGeometry args={[0.82, 0.9, 0.12, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.7} />
      </mesh>

      {/* Main Metallic Storage Tank */}
      <mesh position={[0, 0.68, 0]} onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleClick}>
        <cylinderGeometry args={[0.56, 0.56, 1.12, 20]} />
        <meshStandardMaterial color="#1e293b" roughness={0.32} metalness={0.82} />
      </mesh>

      {/* Amber Level Indicator Rings */}
      {[0.45, 0.92].map((ry) => (
        <mesh key={ry} position={[0, ry, 0]} raycast={noopRaycast}>
          <cylinderGeometry args={[0.59, 0.59, 0.09, 20]} />
          <meshStandardMaterial
            color="#facc15"
            emissive="#eab308"
            emissiveIntensity={0.6}
            roughness={0.25}
          />
        </mesh>
      ))}

      {/* Domed Silo Cap */}
      <mesh position={[0, 1.35, 0]} onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleClick}>
        <cylinderGeometry args={[0.32, 0.56, 0.22, 20]} />
        <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.85} />
      </mesh>

      <Billboard position={[0, 1.78, 0]}>
        <Text fontSize={0.2} color="#fde047" anchorX="center" anchorY="bottom">
          {node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label}
        </Text>
      </Billboard>
    </group>
  );
}

function InfrastructureWorld({
  graph,
  showNetworks,
  showVolumes,
  showStopped,
  onHoverNode,
  onSelectNode,
  controlsRef,
}: SceneProps): React.ReactElement {
  const layout = React.useMemo(
    () => compute3DTopologyLayout(graph, { showStopped }),
    [graph, showStopped],
  );

  const visibleNodes = React.useMemo(
    () =>
      layout.positionedNodes.filter(({ node }) => {
        if (node.kind === 'network' && !showNetworks) return false;
        if (node.kind === 'volume' && !showVolumes) return false;
        return true;
      }),
    [layout, showNetworks, showVolumes],
  );

  const visibleNodeIds = React.useMemo(
    () => new Set(visibleNodes.map((n) => n.node.id)),
    [visibleNodes],
  );

  return (
    <>
      <color attach="background" args={['#050914']} />
      <fog attach="fog" args={['#050914', 28, 78]} />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#bae6fd', '#0b1224', 0.55]} />
      <directionalLight position={[16, 24, 14]} intensity={1.35} color="#e0f2fe" />
      <directionalLight position={[-14, 10, -12]} intensity={0.5} color="#38bdf8" />
      <pointLight position={[0, 7, 0]} intensity={1.6} color="#38bdf8" distance={30} />

      {/* Ground-Level Cyber City Grid */}
      <Grid
        position={[0, 0, 0]}
        args={[80, 80]}
        cellSize={2}
        cellThickness={0.55}
        cellColor="#1e3a5f"
        sectionSize={10}
        sectionThickness={1.1}
        sectionColor="#0ea5e9"
        fadeDistance={58}
        infiniteGrid
      />

      {/* Edges */}
      {graph.edges.map((edge) => {
        if (!visibleNodeIds.has(edge.source) || !visibleNodeIds.has(edge.target)) return null;
        if (edge.kind === 'stack-membership') return null;
        if (edge.kind === 'network-link' && !showNetworks) return null;
        if (edge.kind === 'volume-mount' && !showVolumes) return null;

        const from = layout.positions.get(edge.source);
        const to = layout.positions.get(edge.target);
        if (!from || !to) return null;

        const startPt: [number, number, number] =
          edge.kind === 'host-link' ? [from[0], 0.06, from[2]] : from;
        const endPt: [number, number, number] =
          edge.kind === 'host-link'
            ? [to[0], 0.06, to[2]]
            : edge.kind === 'volume-mount'
              ? [to[0], 0.75, to[2]]
              : to;

        const color =
          edge.kind === 'network-link'
            ? '#22d3ee'
            : edge.kind === 'volume-mount'
              ? '#facc15'
              : '#0ea5e9';

        return (
          <Line
            key={edge.id}
            points={[startPt, endPt]}
            color={color}
            lineWidth={edge.kind === 'host-link' ? 1.8 : 1.15}
            transparent
            opacity={edge.kind === 'host-link' ? 0.45 : 0.65}
          />
        );
      })}

      {/* City Structures & Nodes */}
      {visibleNodes.map(({ node, position }) => {
        switch (node.kind) {
          case 'host':
            return (
              <HostCitadel3D
                key={node.id}
                node={node}
                position={position}
                onHover={onHoverNode}
              />
            );
          case 'stack': {
            const meta = layout.stackMeta.get(node.id) ?? {
              footprint: 2.8,
              buildingHeight: 2.4,
              floorStep: 0.96,
              perFloor: 1 as const,
              moduleWidth: 1.85,
              moduleDepth: 1.85,
              visibleContainerCount: 0,
            };
            return (
              <StackBuilding3D
                key={node.id}
                node={node}
                position={position}
                meta={meta}
                onHover={onHoverNode}
                onSelect={onSelectNode}
              />
            );
          }
          case 'container': {
            const meta = layout.containerMeta.get(node.id) ?? {
              inStack: false,
              width: 1.25,
              depth: 1.25,
              height: 1.3,
            };
            return (
              <ContainerNode3D
                key={node.id}
                node={node}
                position={position}
                meta={meta}
                onHover={onHoverNode}
                onSelect={onSelectNode}
              />
            );
          }
          case 'network':
            return (
              <NetworkNode3D
                key={node.id}
                node={node}
                position={position}
                onHover={onHoverNode}
                onSelect={onSelectNode}
              />
            );
          case 'volume':
            return (
              <VolumeNode3D
                key={node.id}
                node={node}
                position={position}
                onHover={onHoverNode}
                onSelect={onSelectNode}
              />
            );
        }
      })}

      <OrbitControls
        ref={controlsRef}
        target={[0, 1.8, 0]}
        enableDamping
        dampingFactor={0.07}
        minDistance={6}
        maxDistance={60}
        maxPolarAngle={Math.PI / 1.9}
      />
    </>
  );
}

class WebGLErrorBoundary extends React.Component<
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

export function InfrastructureScene({
  graph,
}: {
  graph: InfrastructureGraph;
}): React.ReactElement {
  const navigate = useNavigate();
  const controlsRef = React.useRef<OrbitControlsImpl>(null);
  const [hoveredNode, setHoveredNode] = React.useState<TopologyNode | null>(null);
  const [showNetworks, setShowNetworks] = React.useState(true);
  const [showVolumes, setShowVolumes] = React.useState(true);
  const [showStopped, setShowStopped] = React.useState(true);

  const handleSelectNode = React.useCallback(
    (node: TopologyNode) => {
      if (node.kind === 'stack') {
        navigate(`/stacks/${encodeURIComponent(node.resourceId)}`);
      } else if (node.kind === 'container') {
        navigate(`/containers/${encodeURIComponent(node.resourceId)}`);
      } else if (node.kind === 'network') {
        navigate(`/networks/${encodeURIComponent(node.resourceId)}`);
      } else if (node.kind === 'volume') {
        navigate(`/volumes/${encodeURIComponent(node.resourceId)}`);
      }
    },
    [navigate],
  );

  const handleResetCamera = () => {
    controlsRef.current?.reset();
  };

  return (
    <div className="relative h-[560px] w-full overflow-hidden rounded-xl border border-sky-500/25 bg-[#050914]">
      {/* Controls bar */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={showNetworks ? 'default' : 'secondary'}
          onClick={() => setShowNetworks((v) => !v)}
        >
          {showNetworks ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          Networks
        </Button>
        <Button
          type="button"
          size="sm"
          variant={showVolumes ? 'warning' : 'secondary'}
          onClick={() => setShowVolumes((v) => !v)}
        >
          {showVolumes ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          Volumes
        </Button>
        <Button
          type="button"
          size="sm"
          variant={showStopped ? 'outline' : 'secondary'}
          onClick={() => setShowStopped((v) => !v)}
        >
          {showStopped ? 'Showing Stopped' : 'Hiding Stopped'}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={handleResetCamera}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Camera
        </Button>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 z-10 hidden flex-wrap items-center gap-3 rounded-lg border border-sky-500/20 bg-slate-950/80 px-3 py-2 text-xs text-slate-300 backdrop-blur-md sm:flex">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Lit Floor = Running
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Paused / Volume Silo
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Unhealthy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> Sub-surface Network
        </span>
        <span className="text-slate-500">Drag: Orbit • Scroll: Zoom • Right-drag: Pan</span>
      </div>

      {/* Hover details HUD */}
      {hoveredNode && (
        <div className="pointer-events-none absolute right-3 top-3 z-10 w-72 rounded-xl border border-sky-400/40 bg-slate-950/90 p-3.5 text-xs shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              {hoveredNode.kind}
            </span>
            {hoveredNode.status && (
              <span className="font-mono text-slate-300">{hoveredNode.status}</span>
            )}
          </div>
          <div className="mt-2 truncate text-sm font-semibold text-white">
            {hoveredNode.label}
          </div>
          {hoveredNode.subtitle && (
            <div className="mt-0.5 truncate text-slate-400">{hoveredNode.subtitle}</div>
          )}
          {hoveredNode.kind === 'container' && (
            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2 font-mono">
              <div>
                <span className="text-slate-500">CPU:</span>{' '}
                <span className="text-sky-300">{formatPercent(hoveredNode.cpuPercent)}</span>
              </div>
              <div>
                <span className="text-slate-500">RAM:</span>{' '}
                <span className="text-amber-300">
                  {formatBytes(hoveredNode.memoryUsageBytes)}
                </span>
              </div>
            </div>
          )}
          {hoveredNode.kind !== 'host' && (
            <div className="mt-2 text-[11px] text-sky-400">Click node to inspect details →</div>
          )}
        </div>
      )}

      <WebGLErrorBoundary fallback={<Infrastructure2DFallback graph={graph} />}>
        <Canvas
          camera={{ position: [18, 14, 22], fov: 46 }}
          dpr={[1, 2]}
          gl={{ antialias: true }}
        >
          <InfrastructureWorld
            graph={graph}
            showNetworks={showNetworks}
            showVolumes={showVolumes}
            showStopped={showStopped}
            onHoverNode={setHoveredNode}
            onSelectNode={handleSelectNode}
            controlsRef={controlsRef}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
