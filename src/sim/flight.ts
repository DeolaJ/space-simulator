import {
  vec, add, sub, scale, length, normalize, rotate, quatConj, integrateRotation, clamp, quatLookAt,
  quatFromAxisAngle, FORWARD, type Vec3, type Quat,
} from './math';
import type { ShipStats } from './blueprint';
import type { UniverseRules } from './universe';
import { allBodies, bodyPosition, bodyVelocity, findBody, type StarSystem } from './system';

export const SIM_DT = 1 / 60;
export const STEPS_PER_TICK = 3;   // the server sends a snapshot every 3 steps (20 a second)

export interface ShipInput {
  thrust: number;   // -1..1, forward is positive
  strafeX: number;  // -1..1, right is positive
  strafeY: number;  // -1..1, up is positive
  pitch: number;    // -1..1, nose up is positive
  yaw: number;      // -1..1, nose left is positive
  roll: number;     // -1..1, roll left is positive
  boost: boolean;
  assist: boolean;
  cruise: boolean;
}

export interface ShipState {
  frame: string;    // the body this ship's position and velocity are relative to
  pos: Vec3;
  vel: Vec3;
  rot: Quat;
  angVel: Vec3;     // body frame, rad/s
  cruising: boolean;
  cruiseSpeed: number;
  throttle: number; // 0..1, how hard the main engines are firing, for visuals
}

export interface Environment {
  system: StarSystem;
  rules: UniverseRules;
}

export const IDLE_INPUT: ShipInput = {
  thrust: 0, strafeX: 0, strafeY: 0, pitch: 0, yaw: 0, roll: 0, boost: false, assist: true, cruise: false,
};

const ASSIST_TIME = 0.35;        // seconds the assist takes to reach a target
const MAX_TURN_RATE = 1.1;       // rad/s with assist
const CRUISE_TURN_RATE = 0.45;
const CRUISE_MIN_ALTITUDE = 40_000;
const CRUISE_SPEED_PER_METRE = 0.6;  // cruise speed cap per metre of altitude

export const worldPosition = (env: Environment, state: ShipState, t: number): Vec3 => {
  const body = findBody(env.system, state.frame) ?? env.system.star;
  return add(bodyPosition(body, t), state.pos);
};

// Distance to the nearest surface, and which body it belongs to
export const nearestSurface = (env: Environment, world: Vec3, t: number) => {
  let best = { body: env.system.star, altitude: Infinity };
  for (const body of allBodies(env.system)) {
    const altitude = length(sub(world, bodyPosition(body, t))) - body.radius;
    if (altitude < best.altitude) best = { body, altitude };
  }
  return best;
};

const assistAxis = (desired: number, max: number) => clamp(desired, -max, max);

export const stepShip = (
  state: ShipState, input: ShipInput, stats: ShipStats, env: Environment, t: number, dt = SIM_DT,
): ShipState => {
  const { rules } = env;
  const world = worldPosition(env, state, t);
  const near = nearestSurface(env, world, t);
  const inv = quatConj(state.rot);
  const forward = rotate(state.rot, FORWARD);

  // Cruise: engage, disengage, or drop out when too close to a surface
  let cruising = state.cruising;
  let cruiseSpeed = state.cruiseSpeed;
  let vel = state.vel;
  const h = stats.handling;
  const cruiseFloor = CRUISE_MIN_ALTITUDE * h.cruiseAltitude;
  const topSpeed = rules.flightMaxSpeed * h.topSpeed;
  if (input.cruise && !cruising && stats.canCruise && near.altitude > cruiseFloor) {
    cruising = true;
    cruiseSpeed = Math.max(0, -rotate(inv, vel).z);
  }
  const dropOut = cruising && (!input.cruise || near.altitude < cruiseFloor);
  if (dropOut) {
    cruising = false;
    vel = scale(forward, Math.min(cruiseSpeed, topSpeed));
    cruiseSpeed = 0;
  }

  // Turning
  const maxRate = (cruising ? CRUISE_TURN_RATE : MAX_TURN_RATE) * h.turn;
  const target = vec(input.pitch * maxRate, input.yaw * maxRate, input.roll * maxRate);
  let engineFraction = 0;

  let force = vec();
  if (!cruising) {
    const boost = 1 + 0.5 * h.boost;
    const maxSpeed = topSpeed * (input.boost ? 1 + h.boost : 1);
    const main = stats.mainThrust * (input.boost ? boost : 1);
    const rcs = stats.rcsThrust;
    const local = rotate(inv, vel);

    if (input.assist) {
      const want = vec(input.strafeX * maxSpeed * 0.4, input.strafeY * maxSpeed * 0.4, -input.thrust * maxSpeed);
      const accel = scale(sub(want, local), 1 / ASSIST_TIME);
      const fz = accel.z * stats.mass;
      const engine = fz < 0 ? Math.min(main, -fz) : 0;
      engineFraction = main > 0 ? engine / main : 0;
      force = vec(
        assistAxis(accel.x * stats.mass, rcs),
        assistAxis(accel.y * stats.mass, rcs),
        -engine + assistAxis(fz + engine, rcs),
      );
    } else {
      engineFraction = Math.max(0, input.thrust);
      force = vec(input.strafeX * rcs, input.strafeY * rcs, input.thrust > 0 ? -input.thrust * main : -input.thrust * rcs);
    }
  }

  // Off-centre engines twist the ship; the assist fights it with whatever torque it has
  const engineTorque = scale(stats.engineTorque, engineFraction * (input.boost && !cruising ? 1 + 0.5 * h.boost : 1));
  const cap = stats.torqueCapacity;
  const w = state.angVel;
  let control: Vec3;
  if (input.assist || cruising) {
    control = vec(
      clamp((stats.inertia.x * (target.x - w.x)) / ASSIST_TIME - engineTorque.x, -cap.x, cap.x),
      clamp((stats.inertia.y * (target.y - w.y)) / ASSIST_TIME - engineTorque.y, -cap.y, cap.y),
      clamp((stats.inertia.z * (target.z - w.z)) / ASSIST_TIME - engineTorque.z, -cap.z, cap.z),
    );
  } else {
    control = vec(input.pitch * cap.x, input.yaw * cap.y, input.roll * cap.z);
  }
  const torque = add(control, engineTorque);
  const angVel = vec(
    w.x + (torque.x / stats.inertia.x) * dt,
    w.y + (torque.y / stats.inertia.y) * dt,
    w.z + (torque.z / stats.inertia.z) * dt,
  );
  const rot = integrateRotation(state.rot, angVel, dt);

  let pos = state.pos;
  if (cruising) {
    const cap2 = Math.min(rules.lightSpeed, Math.max(2_000, near.altitude * CRUISE_SPEED_PER_METRE)) * h.cruise;
    const want = Math.max(0, input.thrust) * cap2;
    const rate = want > cruiseSpeed ? 0.5 : 3;
    cruiseSpeed += (want - cruiseSpeed) * Math.min(1, rate * dt);
    vel = scale(rotate(rot, FORWARD), cruiseSpeed);
  } else {
    const frameBody = findBody(env.system, state.frame) ?? env.system.star;
    const r = length(state.pos);
    const gravity = r > 0 ? scale(state.pos, (-frameBody.mu * rules.gravityScale) / (r * r * r)) : vec();
    const accel = add(scale(rotate(rot, force), 1 / stats.mass), gravity);
    vel = add(vel, scale(accel, dt));
    if (rules.linearDrag > 0) vel = scale(vel, 1 - rules.linearDrag * dt);
  }
  pos = add(pos, scale(vel, dt));

  let next: ShipState = {
    frame: state.frame, pos, vel, rot, angVel, cruising, cruiseSpeed,
    throttle: cruising ? Math.max(0, input.thrust) : engineFraction,
  };
  next = updateFrame(next, env, t + dt);
  return collide(next, stats, env);
};

// Moves a ship into the frame of whichever planet it is near, or the star's
export const updateFrame = (state: ShipState, env: Environment, t: number): ShipState => {
  const world = worldPosition(env, state, t);
  let frame = env.system.star;
  for (const planet of env.system.planets) {
    if (length(sub(world, bodyPosition(planet, t))) < planet.soiRadius) {
      frame = planet;
      break;
    }
  }
  if (frame.id === state.frame) return state;
  const old = findBody(env.system, state.frame) ?? env.system.star;
  // In flight the velocity carries over properly. In cruise the drive holds the
  // speed relative to whatever frame the ship is in, so it simply keeps going.
  const vel = state.cruising
    ? state.vel
    : sub(add(state.vel, bodyVelocity(old, t)), bodyVelocity(frame, t));
  return { ...state, frame: frame.id, pos: sub(world, bodyPosition(frame, t)), vel };
};

const collide = (state: ShipState, stats: ShipStats, env: Environment): ShipState => {
  const body = findBody(env.system, state.frame) ?? env.system.star;
  const r = length(state.pos);
  const min = body.radius + stats.radius;
  if (r >= min) return state;
  const n = normalize(state.pos);
  const inward = Math.min(0, n.x * state.vel.x + n.y * state.vel.y + n.z * state.vel.z);
  return {
    ...state,
    pos: scale(n, min),
    vel: sub(state.vel, scale(n, inward * 1.2)),
    cruising: false,
    cruiseSpeed: 0,
  };
};

// Where a ship appears when it arrives in a system
export const spawnState = (env: Environment, slot = 0): ShipState => {
  const { station } = env.system;
  const angle = slot * 0.7;
  const pos = add(station.offset, vec(Math.cos(angle) * 300, 40 + (slot % 4) * 30, 600 + Math.sin(angle) * 300));
  // Look past the station towards the planet, so both are in view
  const toPlanet = rotate(quatFromAxisAngle(vec(0, 1, 0), 0.5), scale(pos, -1));
  return {
    frame: station.planetId,
    pos,
    vel: vec(),
    rot: quatLookAt(toPlanet),
    angVel: vec(),
    cruising: false,
    cruiseSpeed: 0,
    throttle: 0,
  };
};

export const shipSpeed = (state: ShipState) => (state.cruising ? state.cruiseSpeed : length(state.vel));
