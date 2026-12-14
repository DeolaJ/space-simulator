import { vec, sub, scale, type Vec3 } from './math';

// The shape of a generated star system. Positions are in metres, times in seconds.

export interface Orbit {
  semiMajorAxis: number;
  eccentricity: number;
  inclination: number;
  ascendingNode: number;
  argPeriapsis: number;
  meanAnomalyAtEpoch: number;
  period: number;
}

export type PlanetType = 'lava' | 'desert' | 'rocky' | 'ocean' | 'ice' | 'gas';

export interface Body {
  id: string;
  name: string;
  kind: 'star' | 'planet';
  type?: PlanetType;
  radius: number;
  mu: number;              // gravitational parameter, m^3/s^2
  soiRadius: number;       // inside this a ship uses the body as its frame
  colors: string[];        // palette for rendering
  atmosphere?: string;
  ring?: { inner: number; outer: number; color: string };
  orbit?: Orbit;           // around the star; the star itself sits at the origin
  seed: number;
}

export interface Station {
  id: string;
  name: string;
  planetId: string;
  offset: Vec3;            // relative to the planet's centre
}

export interface StarSystem {
  universeId: string;
  index: number;
  name: string;
  galaxyPosition: Vec3;    // light years, for the galaxy map
  star: Body;
  planets: Body[];
  station: Station;
}

export const allBodies = (system: StarSystem) => [system.star, ...system.planets];

export const findBody = (system: StarSystem, id: string) =>
  id === system.star.id ? system.star : system.planets.find(p => p.id === id);

// Solves Kepler's equation for the eccentric anomaly
const eccentricAnomaly = (meanAnomaly: number, e: number) => {
  let E = e < 0.8 ? meanAnomaly : Math.PI;
  for (let i = 0; i < 8; i++) {
    E -= (E - e * Math.sin(E) - meanAnomaly) / (1 - e * Math.cos(E));
  }
  return E;
};

export const orbitPosition = (o: Orbit, t: number): Vec3 => {
  const M = o.meanAnomalyAtEpoch + (2 * Math.PI * t) / o.period;
  const E = eccentricAnomaly(M % (2 * Math.PI), o.eccentricity);
  const a = o.semiMajorAxis;
  // Position in the orbital plane
  const px = a * (Math.cos(E) - o.eccentricity);
  const py = a * Math.sqrt(1 - o.eccentricity ** 2) * Math.sin(E);
  // Rotate into the system frame (y is up, orbits lie close to the x-z plane)
  const cw = Math.cos(o.argPeriapsis), sw = Math.sin(o.argPeriapsis);
  const cO = Math.cos(o.ascendingNode), sO = Math.sin(o.ascendingNode);
  const ci = Math.cos(o.inclination), si = Math.sin(o.inclination);
  const xo = px * cw - py * sw;
  const yo = px * sw + py * cw;
  return vec(xo * cO - yo * ci * sO, yo * si, xo * sO + yo * ci * cO);
};

export const bodyPosition = (body: Body, t: number): Vec3 =>
  body.orbit ? orbitPosition(body.orbit, t) : vec();

export const bodyVelocity = (body: Body, t: number): Vec3 => {
  if (!body.orbit) return vec();
  const h = 0.5;
  return scale(sub(orbitPosition(body.orbit, t + h), orbitPosition(body.orbit, t - h)), 1 / (2 * h));
};
