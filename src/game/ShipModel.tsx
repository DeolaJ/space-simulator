'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeStats, type Blueprint } from '@/sim/blueprint';
import { CELL_SIZE, PART_BY_ID } from '@/sim/parts';

// Builds a ship out of simple shapes, one per part. The model is centred on the
// ship's centre of mass, which is where the simulation says the ship is.

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const tube = (r1: number, r2: number, h: number) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, 20);
  g.rotateX(Math.PI / 2);
  return g;
};

const G = {
  cockpitBody: box(1.6, 1.2, 1.9),
  cockpitGlass: (() => { const g = box(1.1, 0.55, 1.1); g.translate(0, 0.65, -0.3); return g; })(),
  hull: box(1.92, 1.92, 1.92),
  plate: box(1.9, 0.35, 1.9),
  reactor: tube(0.85, 0.85, 1.8),
  reactorBand: (() => { const g = new THREE.TorusGeometry(0.9, 0.12, 8, 24); return g; })(),
  engine: tube(0.6, 0.85, 1.9),
  engineHeavy: tube(0.8, 0.98, 1.95),
  flame: (() => { const g = new THREE.ConeGeometry(0.5, 2.2, 16, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 2.05); return g; })(),
  thruster: new THREE.SphereGeometry(0.42, 12, 8),
  thrusterMount: box(0.5, 0.5, 1.2),
  wing: (() => { const g = box(1.95, 0.16, 1.7); g.translate(0, 0, 0.1); return g; })(),
  cargo: box(1.8, 1.8, 1.8),
  drive: new THREE.TorusGeometry(0.75, 0.22, 10, 28),
  driveCore: tube(0.45, 0.45, 1.6),
};

const metal = (color: string, emissive?: string) =>
  new THREE.MeshStandardMaterial({
    color, metalness: 0.55, roughness: 0.42,
    emissive: emissive ?? '#000000', emissiveIntensity: emissive ? 1.4 : 0,
  });

const flameMaterial = () => new THREE.MeshBasicMaterial({
  color: '#ff9a4d', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
});

interface Props {
  blueprint: Blueprint;
  color: string;
  throttle?: () => number;
  centered?: boolean;
}

export function ShipModel({ blueprint, color, throttle, centered = true }: Props) {
  const flames = useRef<THREE.Mesh[]>([]);
  const { meshes } = useMemo(() => {
    const stats = computeStats(blueprint);
    const com = centered ? stats.centerOfMass : { x: 0, y: 0, z: 0 };
    const m = {
      hull: metal(color),
      dark: metal('#3a4458'),
      frame: metal('#6f7a8f'),
      glass: metal('#9fd8ff', '#1d4a66'),
      reactor: metal('#2b3a33'),
      reactorGlow: metal('#7dffb0', '#3dff8a'),
      engine: metal('#4a4f5c'),
      drive: metal('#b78cff', '#6a3cff'),
      cargo: metal('#c4a46b'),
    };
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material; position: [number, number, number]; rotation?: [number, number, number]; flame?: boolean }[] = [];
    for (const p of blueprint.parts) {
      const spec = PART_BY_ID[p.part];
      if (!spec) continue;
      const pos: [number, number, number] = [p.x * CELL_SIZE - com.x, p.y * CELL_SIZE - com.y, p.z * CELL_SIZE - com.z];
      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, extra: Partial<(typeof list)[number]> = {}) =>
        list.push({ geometry, material, position: pos, ...extra });
      switch (spec.id) {
        case 'cockpit': add(G.cockpitBody, m.hull); add(G.cockpitGlass, m.glass); break;
        case 'hull': add(G.hull, m.hull); break;
        case 'plate': add(G.plate, m.frame); break;
        case 'reactor': add(G.reactor, m.reactor); add(G.reactorBand, m.reactorGlow); break;
        case 'engine': add(G.engine, m.engine); add(G.flame, flameMaterial(), { flame: true }); break;
        case 'engine-heavy': add(G.engineHeavy, m.engine); add(G.flame, flameMaterial(), { flame: true }); break;
        case 'thruster': add(G.thrusterMount, m.dark); add(G.thruster, m.frame); break;
        case 'wing': add(G.wing, m.hull); break;
        case 'cargo': add(G.cargo, m.cargo); break;
        case 'drive': add(G.drive, m.drive); add(G.driveCore, m.dark); break;
      }
    }
    return { meshes: list };
  }, [blueprint, color, centered]);

  useFrame(() => {
    const k = throttle ? throttle() : 0;
    for (const f of flames.current) {
      if (!f) continue;
      f.visible = k > 0.02;
      f.scale.set(0.7 + k * 0.4, 0.7 + k * 0.4, 0.3 + k * 1.1);
    }
  });

  let flameIndex = 0;
  return (
    <group>
      {meshes.map((mesh, i) => {
        const ref = mesh.flame
          ? ((index: number) => (el: THREE.Mesh | null) => { if (el) flames.current[index] = el; })(flameIndex++)
          : undefined;
        return <mesh key={i} ref={ref} geometry={mesh.geometry} material={mesh.material} position={mesh.position} />;
      })}
    </group>
  );
}
