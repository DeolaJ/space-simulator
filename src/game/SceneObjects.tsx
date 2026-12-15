'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Quat, Vec3 } from '@/sim/math';
import type { Body } from '@/sim/system';
import { atmosphereMaterial, planetTexture } from './textures';

export const DUST_RANGE = 400;

export function place(obj: THREE.Object3D | null, p: Vec3) {
  if (obj) obj.position.set(p.x, p.y, p.z);
}

export function orient(obj: THREE.Object3D | null, q: Quat) {
  if (obj) obj.quaternion.set(q.x, q.y, q.z, q.w);
}

export function createSky(count = 7000) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const band = Math.random() < 0.55 ? 0.25 : 1;
    pos.set([s * Math.cos(a) * 1e11, u * band * 1e11, s * Math.sin(a) * 1e11], i * 3);
    color.setHSL(0.55 + Math.random() * 0.15, 0.5, 0.55 + Math.random() * 0.45);
    col.set([color.r, color.g, color.b], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geometry;
}

export function createDust(count = 500) {
  const seeds = new Float32Array(count * 3).map(() => Math.random() * DUST_RANGE);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  return { seeds, geometry };
}

export function updateDust(dust: ReturnType<typeof createDust>, shipPos: Vec3) {
  const attr = dust.geometry.getAttribute('position') as THREE.BufferAttribute;
  const half = DUST_RANGE / 2;
  const wrap = (seed: number, offset: number) => ((((seed - offset) % DUST_RANGE) + DUST_RANGE) % DUST_RANGE) - half;
  for (let i = 0; i < attr.count; i++) {
    attr.setXYZ(
      i,
      wrap(dust.seeds[i * 3], shipPos.x),
      wrap(dust.seeds[i * 3 + 1], shipPos.y),
      wrap(dust.seeds[i * 3 + 2], shipPos.z),
    );
  }
  attr.needsUpdate = true;
}

export function Planet({ body }: { body: Body }) {
  const texture = useMemo(() => planetTexture(body), [body]);
  const atmosphere = useMemo(() => (body.atmosphere ? atmosphereMaterial(body.atmosphere) : null), [body]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group>
      <mesh rotation={[0.2, 0, 0]}>
        <sphereGeometry args={[body.radius, 96, 64]} />
        <meshStandardMaterial map={texture} roughness={0.95} metalness={0} />
      </mesh>
      {atmosphere && (
        <mesh material={atmosphere}>
          <sphereGeometry args={[body.radius * 1.04, 64, 48]} />
        </mesh>
      )}
      {body.ring && (
        <mesh rotation={[-Math.PI / 2 + 0.25, 0, 0]}>
          <ringGeometry args={[body.ring.inner, body.ring.outer, 128]} />
          <meshStandardMaterial color={body.ring.color} side={THREE.DoubleSide} transparent opacity={0.55} roughness={1} />
        </mesh>
      )}
    </group>
  );
}

export function Station() {
  const spin = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.y += dt * 0.05;
  });
  return (
    <group ref={spin}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[120, 14, 16, 64]} />
        <meshStandardMaterial color="#9aa6bd" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[18, 18, 160, 24]} />
        <meshStandardMaterial color="#6d7890" metalness={0.6} roughness={0.4} />
      </mesh>
      {[0, 1, 2, 3].map(i => (
        <mesh
          key={i}
          rotation={[0, (i * Math.PI) / 2, Math.PI / 2]}
          position={[Math.cos((i * Math.PI) / 2) * 60, 0, -Math.sin((i * Math.PI) / 2) * 60]}
        >
          <cylinderGeometry args={[4, 4, 110, 8]} />
          <meshStandardMaterial color="#56607a" />
        </mesh>
      ))}
      <pointLight position={[0, 100, 0]} intensity={2} distance={2000} decay={1} color="#9fd8ff" />
      <mesh position={[0, 82, 0]}>
        <sphereGeometry args={[4, 12, 8]} />
        <meshBasicMaterial color="#5fd4ff" toneMapped={false} />
      </mesh>
    </group>
  );
}
