// Each universe has its own physics. The same ship flies differently in each.

export interface UniverseRules {
  gravityScale: number;     // multiplies every body's gravity
  lightSpeed: number;       // m/s, the cap on cruise speed
  flightMaxSpeed: number;   // m/s, the flight assist speed limit
  linearDrag: number;       // per second; 0 is a true vacuum
}

export interface Universe {
  id: string;
  name: string;
  tagline: string;
  seed: string;
  systemCount: number;
  rules: UniverseRules;
}

export const UNIVERSES: Universe[] = [
  {
    id: 'prime',
    name: 'Prime',
    tagline: 'Balanced physics. A good place to learn your ship.',
    seed: 'prime-7f3a',
    systemCount: 48,
    rules: { gravityScale: 1, lightSpeed: 3e7, flightMaxSpeed: 400, linearDrag: 0 },
  },
  {
    id: 'gravewell',
    name: 'Gravewell',
    tagline: 'Gravity is two and a half times stronger and light is slow. Heavy ships struggle.',
    seed: 'gravewell-19c2',
    systemCount: 32,
    rules: { gravityScale: 2.5, lightSpeed: 1.2e7, flightMaxSpeed: 300, linearDrag: 0 },
  },
  {
    id: 'driftreach',
    name: 'Driftreach',
    tagline: 'Space is thick with drag, gravity is light, and cruise is very fast.',
    seed: 'driftreach-a4e0',
    systemCount: 40,
    rules: { gravityScale: 0.4, lightSpeed: 6e7, flightMaxSpeed: 650, linearDrag: 0.25 },
  },
];

export const getUniverse = (id: string) => UNIVERSES.find(u => u.id === id);
