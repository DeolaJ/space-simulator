// Ship parts. Every part fills one grid cell of CELL_SIZE metres.

export const CELL_SIZE = 2;

export type PartCategory =
  | 'cockpit' | 'hull' | 'reactor' | 'engine' | 'thruster' | 'wing' | 'cargo' | 'drive';

export interface PartSpec {
  id: string;
  name: string;
  category: PartCategory;
  description: string;
  mass: number;        // kg
  power: number;       // kW, positive generates, negative draws
  thrust?: number;     // N, main engines push the ship forward (-Z)
  rcsThrust?: number;  // N, manoeuvring thrust in any direction
  cargo?: number;      // units
  color: string;
}

export const PARTS: PartSpec[] = [
  { id: 'cockpit', name: 'Cockpit', category: 'cockpit', mass: 1400, power: -40, color: '#9fd8ff',
    description: 'Where the pilot sits. Every ship needs exactly one. Has a small reaction wheel.' },
  { id: 'hull', name: 'Hull block', category: 'hull', mass: 700, power: 0, color: '#8b97ad',
    description: 'Structure. Connects parts together.' },
  { id: 'plate', name: 'Light frame', category: 'hull', mass: 250, power: 0, color: '#6f7a8f',
    description: 'A lighter, open frame. Less mass, same reach.' },
  { id: 'reactor', name: 'Reactor', category: 'reactor', mass: 1600, power: 900, color: '#7dffb0',
    description: 'Generates 900 kW. Engines and drives draw from it.' },
  { id: 'engine', name: 'Main engine', category: 'engine', mass: 1100, power: -260, thrust: 240_000, color: '#ffb35c',
    description: '240 kN of forward thrust. Place it off-centre and the ship will want to turn.' },
  { id: 'engine-heavy', name: 'Heavy engine', category: 'engine', mass: 2600, power: -620, thrust: 620_000, color: '#ff7a45',
    description: '620 kN of forward thrust. Power hungry.' },
  { id: 'thruster', name: 'RCS thruster', category: 'thruster', mass: 160, power: -30, rcsThrust: 30_000, color: '#c8d4ff',
    description: 'Manoeuvring thrust in every direction. Further from the centre gives more turning force.' },
  { id: 'wing', name: 'Wing', category: 'wing', mass: 300, power: 0, color: '#5d6b85',
    description: 'Mostly for looks in space. Adds reach for thrusters.' },
  { id: 'cargo', name: 'Cargo pod', category: 'cargo', mass: 1200, power: 0, cargo: 10, color: '#c4a46b',
    description: 'Holds 10 units of cargo.' },
  { id: 'drive', name: 'Cruise drive', category: 'drive', mass: 1800, power: -380, color: '#b78cff',
    description: 'Needed for cruise between planets and for jumps between systems and universes.' },
];

export const PART_BY_ID: Record<string, PartSpec> = Object.fromEntries(PARTS.map(p => [p.id, p]));
