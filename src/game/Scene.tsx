'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  add, length, quatConj, rotate, slerp, sub, vec, type Quat, type Vec3,
} from '@/sim/math';
import { nearestSurface, shipSpeed, worldPosition } from '@/sim/flight';
import { bodyPosition, findBody, type Body } from '@/sim/system';
import { getUniverse } from '@/sim/universe';
import type { GameSession } from './session';
import type { Controls } from './controls';
import { ShipModel } from './ShipModel';
import { atmosphereMaterial, glowTexture, planetTexture } from './textures';
import { pushMessage, useHud } from './store';

// Everything is drawn relative to the player's ship (a floating origin), so the
// numbers handed to the GPU stay small enough for 32-bit floats.

const place = (obj: THREE.Object3D | null, p: Vec3) => {
  if (obj) obj.position.set(p.x, p.y, p.z);
};
const orient = (obj: THREE.Object3D | null, q: Quat) => {
  if (obj) obj.quaternion.set(q.x, q.y, q.z, q.w);
};

interface Props {
  session: GameSession;
  controls: Controls;
  targetIndex: number;
  othersVersion: number;
  labels: React.RefObject<HTMLDivElement | null>;
}

export function Scene({ session, controls, targetIndex, othersVersion, labels }: Props) {
  const { camera } = useThree();
  const system = session.env.system;
  const starRef = useRef<THREE.Group>(null);
  const planetRefs = useRef<(THREE.Group | null)[]>([]);
  const stationRef = useRef<THREE.Group>(null);
  const shipRef = useRef<THREE.Group>(null);
  const skyRef = useRef<THREE.Group>(null);
  const dustRef = useRef<THREE.Points>(null);
  const otherRefs = useRef(new Map<string, THREE.Group>());
  const camRot = useRef<Quat>({ ...session.state.rot });
  const hudClock = useRef(0);
  const frames = useRef({ count: 0, time: 0, fps: 0 });
  const wasCruising = useRef(false);

  const targets = useMemo(() => [
    ...system.planets.map(p => ({ name: p.name, body: p as Body | undefined })),
    { name: system.station.name, body: undefined },
  ], [system]);

  const dust = useMemo(() => {
    const n = 500;
    const seeds = new Float32Array(n * 3).map(() => Math.random() * 400);
    return { seeds, geometry: new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)) };
  }, []);

  const sky = useMemo(() => {
    const n = 7000;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      // Bunch stars towards a band, like the disc of a galaxy
      const band = Math.random() < 0.55 ? 0.25 : 1;
      pos.set([s * Math.cos(a) * 1e11, u * band * 1e11, s * Math.sin(a) * 1e11], i * 3);
      c.setHSL(0.55 + Math.random() * 0.15, 0.5, 0.55 + Math.random() * 0.45);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, []);

  useEffect(() => {
    camRot.current = { ...session.state.rot };
  }, [session, system]);

  const stationPosition = (t: number) => {
    const planet = findBody(system, system.station.planetId)!;
    return add(bodyPosition(planet, t), system.station.offset);
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    session.update(dt, step => controls.read(step));
    const t = session.time;
    const me = session.state;
    const origin = session.worldPosition();

    // Turn cruise off when the ship has no drive or drops out of cruise
    if (controls.cruise && !session.stats.canCruise) {
      controls.cruise = false;
      pushMessage('This ship has no cruise drive');
    }
    if (wasCruising.current && !me.cruising && controls.cruise) {
      controls.cruise = false;
      pushMessage('Dropped out of cruise');
    }
    wasCruising.current = me.cruising;

    place(starRef.current, sub(vec(), origin));
    system.planets.forEach((p, i) => place(planetRefs.current[i], sub(bodyPosition(p, t), origin)));
    place(stationRef.current, sub(stationPosition(t), origin));
    orient(shipRef.current, me.rot);

    for (const [id, other] of session.others) {
      const obj = otherRefs.current.get(id);
      if (!obj || !other.state) continue;
      place(obj, sub(worldPosition(session.env, other.state, t), origin));
      orient(obj, other.state.rot);
    }

    // Chase camera that lags a little behind the ship's turns
    camRot.current = slerp(camRot.current, me.rot, 1 - Math.exp(-7 * dt));
    const r = session.stats.radius;
    const offset = rotate(camRot.current, vec(0, r * 0.45 + 1.5, r * 2.3 + 6));
    camera.position.set(offset.x, offset.y, offset.z);
    camera.quaternion.set(camRot.current.x, camRot.current.y, camRot.current.z, camRot.current.w);
    skyRef.current?.position.copy(camera.position);
    camera.updateMatrixWorld();

    // Screen labels for planets, the station and other pilots
    if (labels.current) {
      const w = labels.current.clientWidth, hgt = labels.current.clientHeight;
      const v = new THREE.Vector3();
      for (const el of labels.current.children as HTMLCollectionOf<HTMLElement>) {
        const key = el.dataset.key!;
        let p: Vec3 | undefined;
        if (key === 'station') p = sub(stationPosition(t), origin);
        else if (key.startsWith('planet:')) {
          const body = findBody(system, key.slice(7));
          if (body) p = sub(bodyPosition(body, t), origin);
        } else {
          const other = session.others.get(key);
          if (other?.state) p = add(sub(worldPosition(session.env, other.state, t), origin), vec(0, other.stats.radius + 2, 0));
        }
        if (!p) { el.style.display = 'none'; continue; }
        v.set(p.x, p.y, p.z).project(camera);
        if (v.z > 1 || v.z < -1) { el.style.display = 'none'; continue; }
        el.style.display = 'block';
        el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * hgt}px) translate(-50%, -100%)`;
      }
    }

    // Space dust gives a sense of speed in normal flight
    if (dustRef.current) {
      dustRef.current.visible = !me.cruising;
      const attr = dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const wrap = (s: number, o: number) => ((((s - o) % 400) + 400) % 400) - 200;
        attr.setXYZ(i, wrap(dust.seeds[i * 3], me.pos.x), wrap(dust.seeds[i * 3 + 1], me.pos.y), wrap(dust.seeds[i * 3 + 2], me.pos.z));
      }
      attr.needsUpdate = true;
    }

    // Frame rate
    const f = frames.current;
    f.count++;
    f.time += delta;
    if (f.time > 0.5) {
      f.fps = f.count / f.time;
      f.count = 0;
      f.time = 0;
    }

    hudClock.current += delta;
    if (hudClock.current < 0.1) return;
    hudClock.current = 0;
    const near = nearestSurface(session.env, origin, t);
    const target = targets[targetIndex % targets.length];
    const targetWorld = target.body ? bodyPosition(target.body, t) : stationPosition(t);
    const toTarget = sub(targetWorld, origin);
    const local = rotate(quatConj(me.rot), toTarget);
    const dist = length(toTarget) - (target.body?.radius ?? 0);
    const flat = Math.hypot(local.x, local.y) || 1;
    const universe = getUniverse(session.universe);
    useHud.setState({
      speed: shipSpeed(me),
      throttle: controls.throttle,
      assist: controls.assist,
      cruiseRequested: controls.cruise,
      cruising: me.cruising,
      frameName: findBody(system, me.frame)?.name ?? system.name,
      nearestName: near.body.name,
      altitude: near.altitude,
      targetName: target.name,
      targetDistance: dist,
      targetDir: { x: local.x / flat, y: local.y / flat, behind: local.z > 0 },
      status: session.status,
      players: session.others.size + 1,
      universeName: universe?.name ?? session.universe,
      systemName: system.name,
      power: session.stats.powerRatio,
      canCruise: session.stats.canCruise,
      fps: f.fps,
    });
  });

  const others = [...session.others.entries()];
  void othersVersion;

  return (
    <>
      <ambientLight intensity={0.12} />
      <group ref={skyRef}>
        <points geometry={sky} frustumCulled={false}>
          <pointsMaterial vertexColors size={1.6} sizeAttenuation={false} depthWrite={false} />
        </points>
      </group>

      <group ref={starRef}>
        <pointLight intensity={3.2} decay={0} color={system.star.colors[0]} />
        <mesh>
          <sphereGeometry args={[system.star.radius, 48, 32]} />
          <meshBasicMaterial color={system.star.colors[0]} toneMapped={false} />
        </mesh>
        <sprite scale={[system.star.radius * 9, system.star.radius * 9, 1]}>
          <spriteMaterial map={glowTexture()} color={system.star.colors[0]} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
      </group>

      {system.planets.map((p, i) => (
        <group key={p.id} ref={el => { planetRefs.current[i] = el; }}>
          <Planet body={p} />
        </group>
      ))}

      <group ref={stationRef}>
        <Station />
      </group>

      <group ref={shipRef}>
        <ShipModel blueprint={session.blueprint} color={session.color} throttle={() => session.state.throttle} />
      </group>

      <points ref={dustRef} geometry={dust.geometry} frustumCulled={false}>
        <pointsMaterial size={0.25} color="#9fb7ff" transparent opacity={0.5} depthWrite={false} />
      </points>

      {others.map(([id, other]) => (
        <group key={id} ref={el => { if (el) otherRefs.current.set(id, el); else otherRefs.current.delete(id); }}>
          <ShipModel blueprint={other.info.blueprint} color={other.info.color} throttle={() => other.state?.throttle ?? 0} />
        </group>
      ))}
    </>
  );
}

function Planet({ body }: { body: Body }) {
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

function Station() {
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
        <mesh key={i} rotation={[0, (i * Math.PI) / 2, Math.PI / 2]} position={[Math.cos((i * Math.PI) / 2) * 60, 0, -Math.sin((i * Math.PI) / 2) * 60]}>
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
