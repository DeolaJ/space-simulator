import { z } from 'zod';
import { CELL_SIZE, PART_BY_ID } from './parts';
import { vec, add, scale, sub, cross, length, type Vec3 } from './math';
import { pilotModifiers } from './pilots';

export const GRID_LIMIT = 8;   // cells may sit from -8 to 8 on each axis
export const MAX_PARTS = 120;

export const placedPartSchema = z.object({
  part: z.string(),
  x: z.number().int(),
  y: z.number().int(),
  z: z.number().int(),
});

export const blueprintSchema = z.object({
  name: z.string().trim().min(1).max(40),
  parts: z.array(placedPartSchema).min(1).max(MAX_PARTS),
});

export type PlacedPart = z.infer<typeof placedPartSchema>;
export type Blueprint = z.infer<typeof blueprintSchema>;

export interface ShipStats {
  mass: number;
  centerOfMass: Vec3;           // metres, in blueprint space
  inertia: Vec3;                // diagonal of the inertia tensor
  mainThrust: number;           // N, after power limits
  rcsThrust: number;            // N, per axis
  engineTorque: Vec3;           // N·m produced when main engines fire at full power
  torqueCapacity: Vec3;         // N·m the ship can produce to turn, per axis
  powerGenerated: number;
  powerDrawn: number;
  powerRatio: number;           // 0..1, how much of the demand the reactors cover
  canCruise: boolean;
  cargo: number;
  radius: number;               // rough bounding radius, for collisions and the camera
  acceleration: number;         // m/s^2 at full main thrust
  handling: {                   // from the pilot flying it
    turn: number;
    topSpeed: number;
    boost: number;
    cruise: number;
    cruiseAltitude: number;
  };
}

export interface BlueprintCheck {
  errors: string[];
  warnings: string[];
}

const REACTION_WHEEL = 60_000; // N·m from the cockpit on every axis

const key = (p: { x: number; y: number; z: number }) => `${p.x},${p.y},${p.z}`;
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export const checkBlueprint = (bp: Blueprint): BlueprintCheck => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cells = new Set<string>();
  const count: Record<string, number> = {};

  for (const p of bp.parts) {
    const spec = PART_BY_ID[p.part];
    if (!spec) {
      errors.push(`Unknown part "${p.part}"`);
      continue;
    }
    if ([p.x, p.y, p.z].some(c => Math.abs(c) > GRID_LIMIT)) {
      errors.push(`${spec.name} is outside the build area`);
    }
    if (cells.has(key(p))) errors.push(`Two parts share the cell ${key(p)}`);
    cells.add(key(p));
    count[spec.category] = (count[spec.category] ?? 0) + 1;
  }

  if ((count.cockpit ?? 0) === 0) errors.push('A ship needs a cockpit');
  if ((count.cockpit ?? 0) > 1) errors.push('A ship can only have one cockpit');
  if ((count.reactor ?? 0) === 0) errors.push('A ship needs at least one reactor');
  if ((count.engine ?? 0) === 0) errors.push('A ship needs at least one main engine');

  // Every part must connect to the rest through its faces
  if (bp.parts.length > 0) {
    const seen = new Set<string>([key(bp.parts[0])]);
    const queue = [bp.parts[0]];
    while (queue.length) {
      const c = queue.pop()!;
      for (const [dx, dy, dz] of NEIGHBOURS) {
        const k = key({ x: c.x + dx, y: c.y + dy, z: c.z + dz });
        if (cells.has(k) && !seen.has(k)) {
          seen.add(k);
          const [x, y, z] = k.split(',').map(Number);
          queue.push({ part: '', x, y, z });
        }
      }
    }
    if (seen.size < cells.size) errors.push('Some parts are not attached to the ship');
  }

  if (errors.length === 0) {
    const stats = computeStats(bp);
    if (stats.powerRatio < 1) {
      warnings.push(`Reactors cover ${Math.round(stats.powerRatio * 100)}% of the power demand, so thrust is reduced`);
    }
    if ((count.thruster ?? 0) === 0) warnings.push('No RCS thrusters, so turning and braking are slow');
    const worst = Math.max(
      Math.abs(stats.engineTorque.x) / stats.torqueCapacity.x,
      Math.abs(stats.engineTorque.y) / stats.torqueCapacity.y,
    );
    if (worst > 1) warnings.push('Engines are off-centre and the thrusters cannot hold a straight line');
    else if (worst > 0.5) warnings.push('Engines are off-centre, so the ship pulls to one side under thrust');
    if (!stats.canCruise) warnings.push('No cruise drive, so this ship cannot cruise or jump');
  }

  return { errors, warnings };
};

// Stats for a ship as flown by a given pilot class (or a neutral pilot)
export const computeStats = (bp: Blueprint, pilotClass?: string): ShipStats => {
  const mod = pilotModifiers(pilotClass);
  const parts = bp.parts
    .map(p => ({ p, spec: PART_BY_ID[p.part], pos: vec(p.x * CELL_SIZE, p.y * CELL_SIZE, p.z * CELL_SIZE) }))
    .filter(x => x.spec);

  const mass = parts.reduce((m, x) => m + x.spec.mass, 0) || 1;
  const com = scale(parts.reduce((acc, x) => add(acc, scale(x.pos, x.spec.mass)), vec()), 1 / mass);

  const powerGenerated = parts.reduce((s, x) => s + Math.max(0, x.spec.power), 0) * (pilotClass ? mod.power : 1);
  const powerDrawn = parts.reduce((s, x) => s + Math.max(0, -x.spec.power), 0);
  const powerRatio = powerDrawn === 0 ? 1 : Math.min(1, powerGenerated / powerDrawn);

  const inertia = vec();
  const torqueCapacity = vec(REACTION_WHEEL, REACTION_WHEEL, REACTION_WHEEL);
  let engineTorque = vec();
  let mainThrust = 0;
  let rcsThrust = 0;
  let radius = CELL_SIZE;
  const selfInertia = (m: number) => (m * CELL_SIZE * CELL_SIZE) / 6;

  for (const x of parts) {
    const r = sub(x.pos, com);
    const m = x.spec.mass;
    inertia.x += m * (r.y * r.y + r.z * r.z) + selfInertia(m);
    inertia.y += m * (r.x * r.x + r.z * r.z) + selfInertia(m);
    inertia.z += m * (r.x * r.x + r.y * r.y) + selfInertia(m);
    radius = Math.max(radius, length(r) + CELL_SIZE);

    if (x.spec.thrust) {
      const thrust = x.spec.thrust * powerRatio * (pilotClass ? mod.thrust : 1);
      mainThrust += thrust;
      engineTorque = add(engineTorque, cross(r, vec(0, 0, -thrust)));
    }
    if (x.spec.rcsThrust) {
      const f = x.spec.rcsThrust * powerRatio * (pilotClass ? mod.rcs : 1);
      rcsThrust += f;
      // A thruster turns the ship harder the further it sits from the axis
      torqueCapacity.x += f * Math.max(CELL_SIZE / 2, Math.hypot(r.y, r.z));
      torqueCapacity.y += f * Math.max(CELL_SIZE / 2, Math.hypot(r.x, r.z));
      torqueCapacity.z += f * Math.max(CELL_SIZE / 2, Math.hypot(r.x, r.y));
    }
  }

  const turn = pilotClass ? mod.turn : 1;
  return {
    mass,
    centerOfMass: com,
    inertia,
    mainThrust,
    rcsThrust: Math.max(rcsThrust, 20_000), // the cockpit has small manoeuvring jets
    engineTorque,
    torqueCapacity: scale(torqueCapacity, turn),
    powerGenerated,
    powerDrawn,
    powerRatio,
    canCruise: parts.some(x => x.spec.category === 'drive') && powerRatio > 0.5,
    cargo: parts.reduce((s, x) => s + (x.spec.cargo ?? 0), 0),
    radius,
    acceleration: mainThrust / mass,
    handling: pilotClass
      ? { turn, topSpeed: mod.topSpeed, boost: mod.boost, cruise: mod.cruise, cruiseAltitude: mod.cruiseAltitude }
      : { turn: 1, topSpeed: 1, boost: 1, cruise: 1, cruiseAltitude: 1 },
  };
};

const P = (part: string, x: number, y: number, z: number): PlacedPart => ({ part, x, y, z });

export interface StarterShip extends Blueprint {
  id: string;
  role: string;
  description: string;
  pros: string[];
  cons: string[];
}

// Ships every pilot can fly straight away
export const STARTER_BLUEPRINTS: StarterShip[] = [
  {
    id: 'kestrel',
    name: 'Kestrel',
    role: 'Scout',
    description: 'The Lanefarers\' standard runner. Light, balanced and easy to learn.',
    pros: ['Balanced thrust, flies straight', 'Has a cruise drive', 'Forgiving for new pilots'],
    cons: ['No cargo', 'Average at everything'],
    parts: [
      P('cockpit', 0, 0, -2), P('hull', 0, 0, -1), P('reactor', 0, 0, 0), P('drive', 0, 0, 1),
      P('engine', 0, 0, 2), P('wing', -1, 0, 0), P('wing', 1, 0, 0),
      P('thruster', -2, 0, 0), P('thruster', 2, 0, 0), P('thruster', 0, 1, 0), P('thruster', 0, -1, 0),
    ],
  },
  {
    id: 'wisp',
    name: 'Wisp',
    role: 'Interceptor',
    description: 'Aegis Wing\'s close-patrol craft. Barely more than a cockpit strapped to an engine.',
    pros: ['Highest acceleration for its size', 'Turns on a coin'],
    cons: ['No cruise drive, so it cannot cruise or jump', 'No cargo'],
    parts: [
      P('cockpit', 0, 0, -1), P('reactor', 0, 0, 0), P('engine', 0, 0, 1),
      P('thruster', -1, 0, 0), P('thruster', 1, 0, 0), P('thruster', 0, 1, 0), P('thruster', 0, -1, 0),
    ],
  },
  {
    id: 'mule',
    name: 'Mule',
    role: 'Hauler',
    description: 'A Deepline workhorse with one engine bolted on the side.',
    pros: ['30 units of cargo', 'Cheap to run'],
    cons: ['Pulls left under thrust', 'Slow to accelerate'],
    parts: [
      P('cockpit', 0, 0, -2), P('hull', 0, 0, -1), P('cargo', 0, 0, 0), P('cargo', -1, 0, 0),
      P('cargo', 1, 0, 0), P('reactor', 0, 0, 1), P('drive', 1, 0, 1), P('hull', 0, 0, 2), P('engine', 1, 0, 2),
      P('thruster', -2, 0, 0), P('thruster', 2, 0, 0), P('thruster', 0, 1, 0), P('thruster', 0, -1, 0),
    ],
  },
  {
    id: 'lancer',
    name: 'Lancer',
    role: 'Racer',
    description: 'Twin heavy engines and two reactors, built for the Veil runs.',
    pros: ['Very fast in a straight line', 'Plenty of spare power'],
    cons: ['Heavy in the turns', 'Long braking distance'],
    parts: [
      P('cockpit', 0, 0, -3), P('hull', 0, 0, -2), P('reactor', 0, 0, -1), P('reactor', 0, 0, 0),
      P('drive', 0, 0, 1), P('hull', -1, 0, 1), P('hull', 1, 0, 1),
      P('engine-heavy', -1, 0, 2), P('engine-heavy', 1, 0, 2), P('hull', 0, 0, 2),
      P('wing', -2, 0, 1), P('wing', 2, 0, 1), P('thruster', -3, 0, 1), P('thruster', 3, 0, 1),
    ],
  },
  {
    id: 'bastion',
    name: 'Bastion',
    role: 'Freighter',
    description: 'A Deepline long-hauler that carries a small colony\'s worth of supplies.',
    pros: ['60 units of cargo', 'Spare power for heavy builds'],
    cons: ['The heaviest starter by far', 'Wide turning circle'],
    parts: [
      P('cockpit', 0, 0, -3), P('hull', 0, 0, -2), P('cargo', -1, 0, -2), P('cargo', 1, 0, -2),
      P('reactor', 0, 0, -1), P('cargo', -1, 0, -1), P('cargo', 1, 0, -1),
      P('reactor', 0, 0, 0), P('cargo', -1, 0, 0), P('cargo', 1, 0, 0),
      P('drive', 0, 0, 1), P('engine', -1, 0, 1), P('engine', 1, 0, 1),
      P('thruster', -2, 0, -1), P('thruster', 2, 0, -1), P('thruster', 0, 1, 0), P('thruster', 0, -1, 0),
    ],
  },
];
