import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls } from '@react-three/drei';
import type { Group } from 'three';
import { Rotate3d, Layers } from 'lucide-react';
import type { DamagedPartItem, Severity, VehicleType } from '../../types';
import { getVehicleMeta } from '../../data/vehicleCatalog';
import { cn } from '../../utils/format';

interface Vehicle3DStageProps {
  vehicleType: VehicleType;
  vehicleColor?: string;
  damageItems: DamagedPartItem[];
  selectedPartId: string | null;
  onSelectPart: (partId: string) => void;
}

function severityColor(sev?: Severity): string | null {
  if (!sev) return null;
  if (sev === 'severe') return '#ef4444';
  if (sev === 'moderate') return '#f59e0b';
  return '#fde047';
}

interface MeshProps {
  vehicleType: VehicleType;
  baseHex: string;
  damageByMeshKey: Map<string, Severity>;
  selectedMeshKey: string | null;
  rotationRad: number;
  onPick: (meshKey: string) => void;
}

const TurntableModel: React.FC<MeshProps> = ({
  vehicleType,
  baseHex,
  damageByMeshKey,
  selectedMeshKey,
  rotationRad,
  onPick,
}) => {
  const grp = useRef<Group>(null);
  useFrame(() => {
    if (grp.current) {
      grp.current.rotation.y += (rotationRad - grp.current.rotation.y) * 0.1;
    }
  });

  const col = (key: string, fallback = baseHex) => {
    const sev = damageByMeshKey.get(key);
    const dmg = severityColor(sev);
    return dmg || fallback;
  };
  const em = (key: string) => {
    const sev = damageByMeshKey.get(key);
    if (selectedMeshKey === key) return '#4d6bfe';
    return severityColor(sev) || '#000000';
  };
  const emInt = (key: string) => {
    if (selectedMeshKey === key) return 0.55;
    return damageByMeshKey.has(key) ? 0.38 : 0;
  };

  if (vehicleType === 'bike') {
    return (
      <group ref={grp} position={[0, -0.35, 0]}>
        {/* Rear wheel */}
        <mesh position={[-1.05, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]} onClick={() => onPick('wheels')}>
          <torusGeometry args={[0.38, 0.11, 16, 36]} />
          <meshStandardMaterial color={col('wheels', '#1e2430')} emissive={em('wheels')} emissiveIntensity={emInt('wheels')} roughness={0.6} />
        </mesh>
        {/* Front wheel */}
        <mesh position={[1.05, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]} onClick={() => onPick('wheels')}>
          <torusGeometry args={[0.38, 0.11, 16, 36]} />
          <meshStandardMaterial color={col('wheels', '#1e2430')} emissive={em('wheels')} emissiveIntensity={emInt('wheels')} roughness={0.6} />
        </mesh>
        {/* Front Fork & Mudguard */}
        <mesh position={[0.88, 0.85, 0]} rotation={[0, 0, -0.32]} onClick={() => onPick('front_bumper')}>
          <boxGeometry args={[0.16, 0.9, 0.24]} />
          <meshStandardMaterial color={col('front_bumper', '#94a3b8')} emissive={em('front_bumper')} emissiveIntensity={emInt('front_bumper')} metalness={0.6} roughness={0.3} />
        </mesh>
        {/* Fuel Tank */}
        <mesh position={[0.18, 1.05, 0]} onClick={() => onPick('hood')}>
          <boxGeometry args={[0.88, 0.38, 0.44]} />
          <meshStandardMaterial color={col('hood')} emissive={em('hood')} emissiveIntensity={emInt('hood')} metalness={0.5} roughness={0.25} />
        </mesh>
        {/* Side Fairing */}
        <mesh position={[0.1, 0.72, 0]} onClick={() => onPick('left_side')}>
          <boxGeometry args={[1.0, 0.42, 0.5]} />
          <meshStandardMaterial color={col('left_side', '#e2e8f0')} emissive={em('left_side')} emissiveIntensity={emInt('left_side')} metalness={0.35} roughness={0.35} />
        </mesh>
        {/* Exhaust */}
        <mesh position={[-0.55, 0.5, 0.32]} rotation={[0, 0, 1.48]} onClick={() => onPick('right_side')}>
          <cylinderGeometry args={[0.06, 0.08, 1.05, 16]} />
          <meshStandardMaterial color={col('right_side', '#cbd5e1')} emissive={em('right_side')} emissiveIntensity={emInt('right_side')} metalness={0.8} roughness={0.2} />
        </mesh>
        {/* Seat & Cowl */}
        <mesh position={[-0.65, 0.96, 0]} onClick={() => onPick('roof')}>
          <boxGeometry args={[0.88, 0.18, 0.36]} />
          <meshStandardMaterial color={col('roof', '#1f2937')} emissive={em('roof')} emissiveIntensity={emInt('roof')} roughness={0.8} />
        </mesh>
        {/* Rear fender */}
        <mesh position={[-1.08, 0.85, 0]} onClick={() => onPick('rear_bumper')}>
          <boxGeometry args={[0.35, 0.18, 0.28]} />
          <meshStandardMaterial color={col('rear_bumper', '#ef4444')} emissive={em('rear_bumper')} emissiveIntensity={emInt('rear_bumper')} roughness={0.35} />
        </mesh>
        {/* Headlight & Visor */}
        <mesh position={[0.92, 1.24, 0]} onClick={() => onPick('headlights')}>
          <boxGeometry args={[0.28, 0.24, 0.3]} />
          <meshStandardMaterial color={col('headlights', '#fef08a')} emissive={em('headlights')} emissiveIntensity={emInt('headlights') + 0.2} />
        </mesh>
        {/* Handlebar */}
        <mesh position={[0.68, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]} onClick={() => onPick('windshield')}>
          <cylinderGeometry args={[0.03, 0.03, 0.9, 12]} />
          <meshStandardMaterial color={col('windshield', '#334155')} emissive={em('windshield')} emissiveIntensity={emInt('windshield')} />
        </mesh>
      </group>
    );
  }

  if (vehicleType === 'lorry') {
    return (
      <group ref={grp} position={[0, -0.45, 0]}>
        {/* Cargo Container */}
        <mesh position={[-0.75, 1.22, 0]} onClick={() => onPick('roof')}>
          <boxGeometry args={[2.55, 1.42, 1.28]} />
          <meshStandardMaterial color={col('roof', '#e2e8f0')} emissive={em('roof')} emissiveIntensity={emInt('roof')} roughness={0.45} metalness={0.2} />
        </mesh>
        {/* Side Panels */}
        <mesh position={[-0.75, 0.72, 0.66]} onClick={() => onPick('left_side')}>
          <boxGeometry args={[2.45, 0.35, 0.08]} />
          <meshStandardMaterial color={col('left_side', '#94a3b8')} emissive={em('left_side')} emissiveIntensity={emInt('left_side')} />
        </mesh>
        <mesh position={[-0.75, 0.72, -0.66]} onClick={() => onPick('right_side')}>
          <boxGeometry args={[2.45, 0.35, 0.08]} />
          <meshStandardMaterial color={col('right_side', '#94a3b8')} emissive={em('right_side')} emissiveIntensity={emInt('right_side')} />
        </mesh>
        {/* Rear Tailgate */}
        <mesh position={[-2.04, 1.22, 0]} onClick={() => onPick('rear_bumper')}>
          <boxGeometry args={[0.08, 1.38, 1.24]} />
          <meshStandardMaterial color={col('rear_bumper', '#cbd5e1')} emissive={em('rear_bumper')} emissiveIntensity={emInt('rear_bumper')} />
        </mesh>
        {/* Driver Cab */}
        <mesh position={[1.18, 1.05, 0]} onClick={() => onPick('hood')}>
          <boxGeometry args={[1.12, 1.18, 1.2]} />
          <meshStandardMaterial color={col('hood', '#facc15')} emissive={em('hood')} emissiveIntensity={emInt('hood')} metalness={0.35} roughness={0.3} />
        </mesh>
        {/* Windshield */}
        <mesh position={[1.74, 1.28, 0]} onClick={() => onPick('windshield')}>
          <boxGeometry args={[0.08, 0.54, 1.08]} />
          <meshStandardMaterial color={col('windshield', '#0f172a')} emissive={em('windshield')} emissiveIntensity={emInt('windshield')} metalness={0.85} roughness={0.1} />
        </mesh>
        {/* Heavy Front Bumper */}
        <mesh position={[1.8, 0.52, 0]} onClick={() => onPick('front_bumper')}>
          <boxGeometry args={[0.16, 0.26, 1.24]} />
          <meshStandardMaterial color={col('front_bumper', '#334155')} emissive={em('front_bumper')} emissiveIntensity={emInt('front_bumper')} metalness={0.7} roughness={0.35} />
        </mesh>
        {/* Headlights */}
        <mesh position={[1.78, 0.72, 0.42]} onClick={() => onPick('headlights')}>
          <boxGeometry args={[0.08, 0.14, 0.24]} />
          <meshStandardMaterial color={col('headlights', '#fef9c3')} emissive={em('headlights')} emissiveIntensity={emInt('headlights') + 0.3} />
        </mesh>
        <mesh position={[1.78, 0.72, -0.42]} onClick={() => onPick('headlights')}>
          <boxGeometry args={[0.08, 0.14, 0.24]} />
          <meshStandardMaterial color={col('headlights', '#fef9c3')} emissive={em('headlights')} emissiveIntensity={emInt('headlights') + 0.3} />
        </mesh>
        {/* Axles & Dual Wheels */}
        {[-1.55, -0.75, 1.25].map((x) =>
          [0.58, -0.58].map((z) => (
            <mesh key={`${x}-${z}`} position={[x, 0.35, z]} rotation={[Math.PI / 2, 0, 0]} onClick={() => onPick('wheels')}>
              <cylinderGeometry args={[0.35, 0.35, 0.22, 24]} />
              <meshStandardMaterial color={col('wheels', '#111827')} emissive={em('wheels')} emissiveIntensity={emInt('wheels')} roughness={0.75} />
            </mesh>
          ))
        )}
      </group>
    );
  }

  if (vehicleType === 'auto') {
    return (
      <group ref={grp} position={[0, -0.35, 0]}>
        <mesh position={[-0.25, 0.92, 0]} onClick={() => onPick('roof')}>
          <boxGeometry args={[1.65, 0.78, 1.02]} />
          <meshStandardMaterial color={col('roof', '#16a34a')} emissive={em('roof')} emissiveIntensity={emInt('roof')} roughness={0.5} />
        </mesh>
        <mesh position={[-0.2, 0.56, 0]} onClick={() => onPick('left_side')}>
          <boxGeometry args={[1.6, 0.42, 1.04]} />
          <meshStandardMaterial color={col('left_side', '#facc15')} emissive={em('left_side')} emissiveIntensity={emInt('left_side')} roughness={0.35} />
        </mesh>
        <mesh position={[0.78, 0.62, 0]} onClick={() => onPick('front_bumper')}>
          <boxGeometry args={[0.52, 0.55, 0.76]} />
          <meshStandardMaterial color={col('front_bumper', '#facc15')} emissive={em('front_bumper')} emissiveIntensity={emInt('front_bumper')} />
        </mesh>
        <mesh position={[0.62, 1.05, 0]} rotation={[0, 0, -0.25]} onClick={() => onPick('windshield')}>
          <boxGeometry args={[0.08, 0.55, 0.88]} />
          <meshStandardMaterial color={col('windshield', '#0f172a')} emissive={em('windshield')} emissiveIntensity={emInt('windshield')} metalness={0.8} roughness={0.1} />
        </mesh>
        <mesh position={[-1.08, 0.6, 0]} onClick={() => onPick('rear_bumper')}>
          <boxGeometry args={[0.14, 0.42, 0.96]} />
          <meshStandardMaterial color={col('rear_bumper', '#16a34a')} emissive={em('rear_bumper')} emissiveIntensity={emInt('rear_bumper')} />
        </mesh>
        {[[0.82, 0], [-0.72, 0.5], [-0.72, -0.5]].map(([x, z], idx) => (
          <mesh key={idx} position={[x, 0.25, z]} rotation={[Math.PI / 2, 0, 0]} onClick={() => onPick('wheels')}>
            <cylinderGeometry args={[0.25, 0.25, 0.16, 20]} />
            <meshStandardMaterial color={col('wheels', '#111827')} emissive={em('wheels')} emissiveIntensity={emInt('wheels')} />
          </mesh>
        ))}
      </group>
    );
  }

  // Car / EV sleek procedural coupe-sedan (mirrors the hero turntable aesthetic!)
  return (
    <group ref={grp} position={[0, -0.35, 0]}>
      {/* Main Chassis / Doors */}
      <mesh position={[0, 0.58, 0]} onClick={() => onPick('doors')}>
        <boxGeometry args={[3.15, 0.48, 1.48]} />
        <meshStandardMaterial color={col('doors')} emissive={em('doors')} emissiveIntensity={emInt('doors')} metalness={0.45} roughness={0.22} />
      </mesh>
      {/* Hood */}
      <mesh position={[1.18, 0.8, 0]} rotation={[0, 0, -0.06]} onClick={() => onPick('hood')}>
        <boxGeometry args={[1.05, 0.14, 1.42]} />
        <meshStandardMaterial color={col('hood')} emissive={em('hood')} emissiveIntensity={emInt('hood')} metalness={0.45} roughness={0.22} />
      </mesh>
      {/* Front Bumper */}
      <mesh position={[1.68, 0.5, 0]} onClick={() => onPick('front_bumper')}>
        <boxGeometry args={[0.28, 0.36, 1.46]} />
        <meshStandardMaterial color={col('front_bumper')} emissive={em('front_bumper')} emissiveIntensity={emInt('front_bumper')} metalness={0.35} roughness={0.28} />
      </mesh>
      {/* Rear Bumper */}
      <mesh position={[-1.68, 0.52, 0]} onClick={() => onPick('rear_bumper')}>
        <boxGeometry args={[0.28, 0.38, 1.46]} />
        <meshStandardMaterial color={col('rear_bumper')} emissive={em('rear_bumper')} emissiveIntensity={emInt('rear_bumper')} metalness={0.35} roughness={0.28} />
      </mesh>
      {/* Trunk */}
      <mesh position={[-1.26, 0.82, 0]} onClick={() => onPick('trunk')}>
        <boxGeometry args={[0.76, 0.16, 1.38]} />
        <meshStandardMaterial color={col('trunk')} emissive={em('trunk')} emissiveIntensity={emInt('trunk')} metalness={0.45} roughness={0.22} />
      </mesh>
      {/* Left Quarter Panel */}
      <mesh position={[-0.78, 0.68, 0.75]} onClick={() => onPick('left_side')}>
        <boxGeometry args={[1.25, 0.42, 0.08]} />
        <meshStandardMaterial color={col('left_side')} emissive={em('left_side')} emissiveIntensity={emInt('left_side')} metalness={0.4} roughness={0.22} />
      </mesh>
      {/* Right Quarter Panel */}
      <mesh position={[-0.78, 0.68, -0.75]} onClick={() => onPick('right_side')}>
        <boxGeometry args={[1.25, 0.42, 0.08]} />
        <meshStandardMaterial color={col('right_side')} emissive={em('right_side')} emissiveIntensity={emInt('right_side')} metalness={0.4} roughness={0.22} />
      </mesh>
      {/* Cabin & Roof */}
      <mesh position={[-0.18, 1.08, 0]} onClick={() => onPick('roof')}>
        <boxGeometry args={[1.65, 0.44, 1.26]} />
        <meshStandardMaterial color={col('roof', '#111827')} emissive={em('roof')} emissiveIntensity={emInt('roof')} metalness={0.7} roughness={0.18} />
      </mesh>
      {/* Windshield */}
      <mesh position={[0.68, 1.05, 0]} rotation={[0, 0, -0.58]} onClick={() => onPick('windshield')}>
        <boxGeometry args={[0.08, 0.56, 1.2]} />
        <meshStandardMaterial color={col('windshield', '#0f172a')} emissive={em('windshield')} emissiveIntensity={emInt('windshield')} metalness={0.9} roughness={0.08} />
      </mesh>
      {/* Headlights */}
      <mesh position={[1.76, 0.66, 0.48]} onClick={() => onPick('headlights')}>
        <boxGeometry args={[0.14, 0.12, 0.34]} />
        <meshStandardMaterial color={col('headlights', '#e0f2fe')} emissive={col('headlights', '#bae6fd')} emissiveIntensity={0.65} />
      </mesh>
      <mesh position={[1.76, 0.66, -0.48]} onClick={() => onPick('headlights')}>
        <boxGeometry args={[0.14, 0.12, 0.34]} />
        <meshStandardMaterial color={col('headlights', '#e0f2fe')} emissive={col('headlights', '#bae6fd')} emissiveIntensity={0.65} />
      </mesh>
      {/* Taillight bar (signature glowing strip!) */}
      <mesh position={[-1.81, 0.72, 0]} onClick={() => onPick('rear_bumper')}>
        <boxGeometry args={[0.06, 0.08, 1.24]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.2} />
      </mesh>
      {/* Side Mirrors */}
      <mesh position={[0.52, 0.9, 0.8]} onClick={() => onPick('mirrors')}>
        <boxGeometry args={[0.18, 0.1, 0.16]} />
        <meshStandardMaterial color={col('mirrors', '#1f2937')} emissive={em('mirrors')} emissiveIntensity={emInt('mirrors')} />
      </mesh>
      <mesh position={[0.52, 0.9, -0.8]} onClick={() => onPick('mirrors')}>
        <boxGeometry args={[0.18, 0.1, 0.16]} />
        <meshStandardMaterial color={col('mirrors', '#1f2937')} emissive={em('mirrors')} emissiveIntensity={emInt('mirrors')} />
      </mesh>
      {/* Wheels */}
      {[[1.08, 0.72], [1.08, -0.72], [-1.08, 0.72], [-1.08, -0.72]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.34, z]} rotation={[Math.PI / 2, 0, 0]} onClick={() => onPick('wheels')}>
          <cylinderGeometry args={[0.34, 0.34, 0.22, 28]} />
          <meshStandardMaterial color={col('wheels', '#0f172a')} emissive={em('wheels')} emissiveIntensity={emInt('wheels')} roughness={0.5} metalness={0.5} />
        </mesh>
      ))}
    </group>
  );
};

export const Vehicle3DStage: React.FC<Vehicle3DStageProps> = ({
  vehicleType,
  vehicleColor,
  damageItems,
  selectedPartId,
  onSelectPart,
}) => {
  const [viewMode, setViewMode] = useState<'3d' | 'scheme'>('3d');
  const [angleDeg, setAngleDeg] = useState<number>(218);
  const meta = getVehicleMeta(vehicleType);

  const damageByMeshKey = useMemo(() => {
    const map = new Map<string, Severity>();
    for (const d of damageItems) {
      if (d.isPreExisting) continue;
      const def = meta.parts.find((p) => p.id === d.partId);
      if (def) map.set(def.meshKey, d.severity);
    }
    return map;
  }, [damageItems, meta.parts]);

  const selectedMeshKey = useMemo(() => {
    if (!selectedPartId) return null;
    return meta.parts.find((p) => p.id === selectedPartId)?.meshKey ?? null;
  }, [selectedPartId, meta.parts]);

  const handlePickMeshKey = (meshKey: string) => {
    const match = meta.parts.find((p) => p.meshKey === meshKey);
    if (match) onSelectPart(match.id);
  };

  const normalizedHex = useMemo(() => {
    const c = (vehicleColor || '').toLowerCase();
    if (c.includes('black')) return '#1e293b';
    if (c.includes('red')) return '#b91c1c';
    if (c.includes('blue')) return '#1d4ed8';
    if (c.includes('silver') || c.includes('grey') || c.includes('gray')) return '#cbd5e1';
    if (c.includes('green')) return '#15803d';
    if (c.includes('yellow')) return '#eab308';
    return '#f1f5f9';
  }, [vehicleColor]);

  return (
    <div className="relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border border-[#E6D9BD] bg-gradient-to-b from-[#FFFFFF] via-[#FBF8F0] to-[#F1E8D5] p-4 dark:border-gold-500/20 dark:from-obsidian-850/60 dark:to-obsidian-950">
      {/* Mode Toggle Top Left */}
      <div className="z-10 flex w-full items-center justify-between">
        <div className="inline-flex rounded-xl border border-[#E4D6B8] bg-white p-1 shadow-sm dark:border-gold-500/25 dark:bg-obsidian-950/70">
          <button
            onClick={() => setViewMode('3d')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
              viewMode === '3d'
                ? 'gold-gradient text-white shadow-sm'
                : 'text-[#6B6152] hover:text-onyx-900 dark:text-ivory-300'
            )}
          >
            <Rotate3d className="h-3.5 w-3.5" />
            3D Studio
          </button>
          <button
            onClick={() => setViewMode('scheme')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
              viewMode === 'scheme'
                ? 'gold-gradient text-white shadow-sm'
                : 'text-[#6B6152] hover:text-onyx-900 dark:text-ivory-300'
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            Zone Map
          </button>
        </div>

        {/* Severity Legend */}
        <div className="hidden items-center gap-3 text-[11px] font-semibold text-[#6B6152] dark:text-ivory-300 sm:flex">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" /> Minor
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Moderate
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Severe
          </span>
        </div>
      </div>

      {/* Stage Body */}
      <div className="relative h-[220px] w-full sm:h-[280px] lg:h-[310px]">
        {viewMode === '3d' ? (
          <>
            <Canvas shadows camera={{ position: [0, 1.85, 5.2], fov: 36 }}>
              <ambientLight intensity={1.0} />
              <spotLight position={[6, 8, 6]} angle={0.35} penumbra={1} intensity={2.2} color="#fff7e6" castShadow />
              <pointLight position={[-6, 3, -4]} intensity={0.85} color="#d8b56b" />
              <TurntableModel
                vehicleType={vehicleType}
                baseHex={normalizedHex}
                damageByMeshKey={damageByMeshKey}
                selectedMeshKey={selectedMeshKey}
                rotationRad={(angleDeg * Math.PI) / 180}
                onPick={handlePickMeshKey}
              />
              <ContactShadows position={[0, -0.45, 0]} opacity={0.36} scale={9} blur={2.3} color="#4d3d22" />
              <Environment preset="studio" />
              <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 2.15} minPolarAngle={Math.PI / 5} />
            </Canvas>
            <div className="turntable-ring pointer-events-none absolute bottom-6 left-1/2 h-16 w-[84%] -translate-x-1/2" />
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-4">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-300">
              Interactive {meta.label} Zone Blueprint — Select any panel
            </p>
            <div className="grid w-full max-w-xl grid-cols-2 gap-2 sm:grid-cols-3">
              {meta.parts.map((part) => {
                const dmg = damageItems.find((d) => d.partId === part.id && !d.isPreExisting);
                const isSelected = selectedPartId === part.id;
                return (
                  <button
                    key={part.id}
                    onClick={() => onSelectPart(part.id)}
                    className={cn(
                      'flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition',
                      isSelected
                        ? 'border-gold-500 bg-gold-100 text-onyx-900 shadow-sm dark:bg-gold-500/20 dark:text-white'
                        : dmg?.severity === 'severe'
                        ? 'border-rose-300 bg-rose-50 text-rose-900'
                        : dmg?.severity === 'moderate'
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : dmg?.severity === 'minor'
                        ? 'border-yellow-300 bg-yellow-50 text-yellow-900'
                        : 'border-[#E6D9BD] bg-white text-[#3B332A] hover:border-gold-400 dark:border-white/10 dark:bg-white/[0.03] dark:text-ivory-200'
                    )}
                  >
                    <span className="truncate text-xs font-bold">{part.zoneGroup}</span>
                    {dmg ? (
                      <span
                        className={cn(
                          'ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase',
                          dmg.severity === 'severe' ? 'bg-rose-600 text-white' : dmg.severity === 'moderate' ? 'bg-amber-500 text-white' : 'bg-yellow-400 text-onyx-900'
                        )}
                      >
                        {dmg.severity[0]}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-700">OK</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Brushed Gold Turntable Angle Slider */}
      {viewMode === '3d' && (
        <div className="z-10 flex w-full max-w-xs items-center gap-3 pt-1">
          <input
            type="range"
            min={0}
            max={360}
            value={angleDeg}
            onChange={(e) => setAngleDeg(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-[#DFD2B6] accent-[#B88A3B] dark:bg-white/15"
          />
          <span className="w-11 rounded-md border border-[#DFD2B6] bg-white py-0.5 text-center font-mono text-[11px] font-bold text-onyx-900 shadow-sm dark:border-gold-500/30 dark:bg-obsidian-900 dark:text-gold-200">
            {angleDeg}°
          </span>
        </div>
      )}
    </div>
  );
};
