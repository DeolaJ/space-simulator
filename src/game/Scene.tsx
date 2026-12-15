'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { add, length, quatConj, rotate, slerp, sub, vec, type Quat, type Vec3 } from '@/sim/math';
import { nearestSurface, shipSpeed, worldPosition } from '@/sim/flight';
import { bodyPosition, findBody, type Body, type StarSystem } from '@/sim/system';
import { getUniverse } from '@/sim/universe';
import type { GameSession } from './session';
import type { Controls } from './controls';
import { ShipModel } from './ShipModel';
import { glowTexture } from './textures';
import { pushMessage, useHud } from './store';
import { Planet, Station, createDust, createSky, orient, place, updateDust } from './SceneObjects';

interface Props {
  session: GameSession;
  controls: Controls;
  targetIndex: number;
  othersVersion: number;
  labels: React.RefObject<HTMLDivElement | null>;
}

interface Target {
  name: string;
  body?: Body;
}

function listTargets(starSystem: StarSystem): Target[] {
  const planets = starSystem.planets.map(p => ({ name: p.name, body: p }));
  return [...planets, { name: starSystem.station.name }];
}

export function Scene({ session, controls, targetIndex, othersVersion, labels }: Props) {
  const { camera } = useThree();
  const starSystem = session.env.system;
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

  const targets = useMemo(() => listTargets(starSystem), [starSystem]);
  const dust = useMemo(() => createDust(), []);
  const sky = useMemo(() => createSky(), []);

  useEffect(() => {
    camRot.current = { ...session.state.rot };
  }, [session, starSystem]);

  const stationPosition = (t: number) => {
    const planet = findBody(starSystem, starSystem.station.planetId)!;
    return add(bodyPosition(planet, t), starSystem.station.offset);
  };

  const syncCruise = (cruising: boolean) => {
    if (controls.cruise && !session.stats.canCruise) {
      controls.cruise = false;
      pushMessage('This ship has no cruise drive');
    }
    if (wasCruising.current && !cruising && controls.cruise) {
      controls.cruise = false;
      pushMessage('Dropped out of cruise');
    }
    wasCruising.current = cruising;
  };

  const updateCamera = (rot: Quat, dt: number) => {
    camRot.current = slerp(camRot.current, rot, 1 - Math.exp(-7 * dt));
    const r = session.stats.radius;
    const offset = rotate(camRot.current, vec(0, r * 0.45 + 1.5, r * 2.3 + 6));
    camera.position.set(offset.x, offset.y, offset.z);
    camera.quaternion.set(camRot.current.x, camRot.current.y, camRot.current.z, camRot.current.w);
    skyRef.current?.position.copy(camera.position);
    camera.updateMatrixWorld();
  };

  const labelPosition = (key: string, origin: Vec3, t: number): Vec3 | undefined => {
    if (key === 'station') return sub(stationPosition(t), origin);
    if (key.startsWith('planet:')) {
      const body = findBody(starSystem, key.slice(7));
      return body ? sub(bodyPosition(body, t), origin) : undefined;
    }
    const other = session.others.get(key);
    if (!other?.state) return undefined;
    return add(sub(worldPosition(session.env, other.state, t), origin), vec(0, other.stats.radius + 2, 0));
  };

  const updateLabels = (origin: Vec3, t: number) => {
    const root = labels.current;
    if (!root) return;
    const width = root.clientWidth;
    const height = root.clientHeight;
    const v = new THREE.Vector3();
    for (const el of root.children as HTMLCollectionOf<HTMLElement>) {
      const p = labelPosition(el.dataset.key!, origin, t);
      if (p) v.set(p.x, p.y, p.z).project(camera);
      if (!p || v.z > 1 || v.z < -1) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
      el.style.transform = `translate(${(v.x * 0.5 + 0.5) * width}px, ${(-v.y * 0.5 + 0.5) * height}px) translate(-50%, -100%)`;
    }
  };

  const countFrame = (delta: number) => {
    const f = frames.current;
    f.count++;
    f.time += delta;
    if (f.time > 0.5) {
      f.fps = f.count / f.time;
      f.count = 0;
      f.time = 0;
    }
  };

  const updateHud = (origin: Vec3, t: number) => {
    const me = session.state;
    const near = nearestSurface(session.env, origin, t);
    const target = targets[targetIndex % targets.length];
    const targetWorld = target.body ? bodyPosition(target.body, t) : stationPosition(t);
    const toTarget = sub(targetWorld, origin);
    const local = rotate(quatConj(me.rot), toTarget);
    const flat = Math.hypot(local.x, local.y) || 1;
    useHud.setState({
      speed: shipSpeed(me),
      throttle: controls.throttle,
      assist: controls.assist,
      cruiseRequested: controls.cruise,
      cruising: me.cruising,
      frameName: findBody(starSystem, me.frame)?.name ?? starSystem.name,
      nearestName: near.body.name,
      altitude: near.altitude,
      targetName: target.name,
      targetDistance: length(toTarget) - (target.body?.radius ?? 0),
      targetDir: { x: local.x / flat, y: local.y / flat, behind: local.z > 0 },
      status: session.status,
      players: session.others.size + 1,
      universeName: getUniverse(session.universe)?.name ?? session.universe,
      systemName: starSystem.name,
      power: session.stats.powerRatio,
      canCruise: session.stats.canCruise,
      fps: frames.current.fps,
    });
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    session.update(dt, step => controls.read(step));
    const t = session.time;
    const me = session.state;
    const origin = session.worldPosition();

    syncCruise(me.cruising);

    place(starRef.current, sub(vec(), origin));
    starSystem.planets.forEach((p, i) => place(planetRefs.current[i], sub(bodyPosition(p, t), origin)));
    place(stationRef.current, sub(stationPosition(t), origin));
    orient(shipRef.current, me.rot);

    for (const [id, other] of session.others) {
      const obj = otherRefs.current.get(id);
      if (!obj || !other.state) continue;
      place(obj, sub(worldPosition(session.env, other.state, t), origin));
      orient(obj, other.state.rot);
    }

    updateCamera(me.rot, dt);
    updateLabels(origin, t);

    if (dustRef.current) {
      dustRef.current.visible = !me.cruising;
      updateDust(dust, me.pos);
    }

    countFrame(delta);
    hudClock.current += delta;
    if (hudClock.current < 0.1) return;
    hudClock.current = 0;
    updateHud(origin, t);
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
        <pointLight intensity={3.2} decay={0} color={starSystem.star.colors[0]} />
        <mesh>
          <sphereGeometry args={[starSystem.star.radius, 48, 32]} />
          <meshBasicMaterial color={starSystem.star.colors[0]} toneMapped={false} />
        </mesh>
        <sprite scale={[starSystem.star.radius * 9, starSystem.star.radius * 9, 1]}>
          <spriteMaterial
            map={glowTexture()}
            color={starSystem.star.colors[0]}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            transparent
            toneMapped={false}
          />
        </sprite>
      </group>

      {starSystem.planets.map((p, i) => (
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
        <group
          key={id}
          ref={el => {
            if (el) otherRefs.current.set(id, el);
            else otherRefs.current.delete(id);
          }}
        >
          <ShipModel blueprint={other.info.blueprint} color={other.info.color} throttle={() => other.state?.throttle ?? 0} />
        </group>
      ))}
    </>
  );
}
