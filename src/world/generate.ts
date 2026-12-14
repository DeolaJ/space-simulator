import { vec, type Vec3 } from '@/sim/math';
import { getUniverse, type Universe } from '@/sim/universe';
import type { Body, PlanetType, StarSystem } from '@/sim/system';

// Everything here is generated from seeds, so the server and every client build
// the same systems without storing or sending them.

const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export const createRng = (seed: string | number) => {
  let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    int: (min: number, max: number) => Math.floor(min + (max - min + 1) * next()),
    pick: <T,>(items: T[]) => items[Math.floor(next() * items.length)],
    seed: () => Math.floor(next() * 2 ** 31),
  };
};

type Rng = ReturnType<typeof createRng>;

const START = ['ka', 've', 'or', 'tal', 'mir', 'sen', 'dra', 'ul', 'iss', 'ber', 'no', 'qua', 'zen', 'hal', 'ry', 'ost', 'el', 'cor', 'vas', 'tem'];
const MIDDLE = ['ra', 'li', 'on', 'e', 'an', 'ti', 'ro', 'u', 'ae', 'is', 'ven', 'ka'];
const END = ['th', 'ris', 'nor', 'des', 'ax', 'el', 'um', 'ia', 'on', 'ar', 'ys', 'or', 'en'];

const makeName = (rng: Rng) => {
  const parts = [rng.pick(START)];
  if (rng.next() < 0.6) parts.push(rng.pick(MIDDLE));
  parts.push(rng.pick(END));
  const name = parts.join('');
  return name[0].toUpperCase() + name.slice(1);
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

const PALETTES: Record<PlanetType, { colors: string[][]; atmosphere?: string; gravity: [number, number] }> = {
  lava: { colors: [['#2a0d08', '#ff5a1f', '#ffb347'], ['#1c0f0d', '#d9391a', '#ff8c42']], atmosphere: '#ff7043', gravity: [6, 12] },
  desert: { colors: [['#a8743f', '#e0b878', '#7a4a26'], ['#c98a4b', '#f2d29b', '#8c5a32']], atmosphere: '#ffcc80', gravity: [4, 9] },
  rocky: { colors: [['#5d5a57', '#8f8a84', '#3c3a38'], ['#6b5e52', '#a39383', '#433a33']], gravity: [3, 8] },
  ocean: { colors: [['#0b3d6b', '#1e88c7', '#3f9b4f'], ['#0d2f57', '#2a6fb0', '#c9b27c']], atmosphere: '#7fc8ff', gravity: [7, 12] },
  ice: { colors: [['#cfe8f5', '#8fb8d8', '#ffffff'], ['#d9f0ff', '#9ec5e8', '#6e8fb0']], atmosphere: '#c9ecff', gravity: [3, 7] },
  gas: { colors: [['#c9a27a', '#e8d2b0', '#8c6440', '#f0e3cc'], ['#6c8fc7', '#a9c4ea', '#3d5f99', '#dfe9f7'], ['#b9c97a', '#e6efb4', '#7f8f45']], atmosphere: '#ffe9c4', gravity: [14, 26] },
};

const planetType = (rng: Rng, index: number, count: number): PlanetType => {
  const zone = index / Math.max(1, count - 1);
  if (zone < 0.2) return rng.pick(['lava', 'desert', 'rocky']);
  if (zone < 0.5) return rng.pick(['ocean', 'rocky', 'desert', 'ocean']);
  if (zone < 0.8) return rng.pick(['gas', 'gas', 'ice', 'rocky']);
  return rng.pick(['ice', 'gas']);
};

// A star's colour from its temperature in kelvin
const starColor = (k: number) => {
  if (k < 3800) return '#ffb27a';
  if (k < 5200) return '#ffd9a8';
  if (k < 6500) return '#fff4e0';
  if (k < 8500) return '#e8eeff';
  return '#b9cdff';
};

export const galaxyPosition = (universe: Universe, index: number): Vec3 => {
  const rng = createRng(`${universe.seed}:galaxy:${index}`);
  const arm = index % 3;
  const r = 1500 + rng.next() * 30_000;
  const angle = (arm * 2 * Math.PI) / 3 + r / 7000 + rng.range(-0.35, 0.35);
  return vec(Math.cos(angle) * r, rng.range(-600, 600), Math.sin(angle) * r);
};

export const systemName = (universe: Universe, index: number) =>
  makeName(createRng(`${universe.seed}:name:${index}`));

export const generateSystem = (universeId: string, index: number): StarSystem => {
  const universe = getUniverse(universeId);
  if (!universe || index < 0 || index >= universe.systemCount || !Number.isInteger(index)) {
    throw new Error(`No system ${index} in universe ${universeId}`);
  }
  const rng = createRng(`${universe.seed}:system:${index}`);
  const name = systemName(universe, index);
  const temperature = rng.range(3000, 11000);
  const starRadius = rng.range(1.5e7, 4e7);

  const star: Body = {
    id: 'star',
    name,
    kind: 'star',
    radius: starRadius,
    mu: 250 * starRadius * starRadius,
    soiRadius: Infinity,
    colors: [starColor(temperature)],
    seed: rng.seed(),
  };

  const count = rng.int(3, 8);
  const planets: Body[] = [];
  let a = rng.range(5e8, 8e8);
  for (let i = 0; i < count; i++) {
    const type = planetType(rng, i, count);
    const palette = PALETTES[type];
    const radius = type === 'gas' ? rng.range(1.6e6, 4e6) : rng.range(2e5, 8e5);
    const gravity = rng.range(...palette.gravity);
    planets.push({
      id: `p${i}`,
      name: `${name} ${ROMAN[i]}`,
      kind: 'planet',
      type,
      radius,
      mu: gravity * radius * radius,
      soiRadius: Math.min(radius * 80, a * 0.08),
      colors: rng.pick(palette.colors),
      atmosphere: palette.atmosphere,
      ring: type === 'gas' && rng.next() < 0.5
        ? { inner: radius * 1.4, outer: radius * rng.range(2, 2.6), color: rng.pick(['#d8c7a8', '#a9b8cc', '#c9a98a']) }
        : undefined,
      orbit: {
        semiMajorAxis: a,
        eccentricity: rng.range(0, 0.06),
        inclination: rng.range(-0.04, 0.04),
        ascendingNode: rng.range(0, Math.PI * 2),
        argPeriapsis: rng.range(0, Math.PI * 2),
        meanAnomalyAtEpoch: rng.range(0, Math.PI * 2),
        // Shorter than real orbits so planets visibly move
        period: 3600 * (a / 6e8) ** 1.5,
      },
      seed: rng.seed(),
    });
    a *= rng.range(1.45, 1.9);
  }

  // The station orbits a solid planet, preferring an ocean world
  const home = planets.find(p => p.type === 'ocean') ?? planets.find(p => p.type !== 'gas') ?? planets[0];
  const stationAngle = rng.range(0, Math.PI * 2);
  const stationDistance = home.radius * 2.5;

  return {
    universeId,
    index,
    name,
    galaxyPosition: galaxyPosition(universe, index),
    star,
    planets,
    station: {
      id: 'station',
      name: `${makeName(rng)} Station`,
      planetId: home.id,
      offset: vec(Math.cos(stationAngle) * stationDistance, 0, Math.sin(stationAngle) * stationDistance),
    },
  };
};

export interface SystemSummary {
  index: number;
  name: string;
  position: Vec3;
}

export const listSystems = (universeId: string): SystemSummary[] => {
  const universe = getUniverse(universeId);
  if (!universe) return [];
  return Array.from({ length: universe.systemCount }, (_, index) => ({
    index,
    name: systemName(universe, index),
    position: galaxyPosition(universe, index),
  }));
};

const cache = new Map<string, StarSystem>();
export const getSystem = (universeId: string, index: number) => {
  const key = `${universeId}:${index}`;
  let system = cache.get(key);
  if (!system) {
    system = generateSystem(universeId, index);
    cache.set(key, system);
  }
  return system;
};
