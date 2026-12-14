// The pilots you can play as. Each comes from a faction in the lore (docs/LORE.md)
// and changes how any ship flies under their hands. A modifier of 1 means no change.

export interface PilotModifiers {
  thrust: number;          // main engine force
  rcs: number;             // manoeuvring thrusters, which also brake
  turn: number;            // turning force and the assist's turn rate
  topSpeed: number;        // flight assist speed limit
  boost: number;           // how much extra boost gives
  cruise: number;          // cruise speed
  cruiseAltitude: number;  // how close to a surface cruise can run
  power: number;           // reactor output
}

export interface PilotClass {
  id: string;
  name: string;
  title: string;
  faction: string;
  color: string;
  bio: string;
  pros: string[];
  cons: string[];
  modifiers: PilotModifiers;
}

const base: PilotModifiers = {
  thrust: 1, rcs: 1, turn: 1, topSpeed: 1, boost: 1, cruise: 1, cruiseAltitude: 1, power: 1,
};

export const PILOT_CLASSES: PilotClass[] = [
  {
    id: 'courier',
    name: 'Ryn Calder',
    title: 'Lane Courier',
    faction: 'Lanefarers Guild',
    color: '#5fd4ff',
    bio: 'Grew up on the relay stations that keep the lanes between the three realms lit. Has carried sealed cargo through every system in Prime and never once been late.',
    pros: ['Cruise 25% faster', 'Top speed 10% higher'],
    cons: ['Main engines 10% weaker'],
    modifiers: { ...base, cruise: 1.25, topSpeed: 1.1, thrust: 0.9 },
  },
  {
    id: 'ace',
    name: 'Oska Venn',
    title: 'Aegis Wing Ace',
    faction: 'Aegis Wing',
    color: '#ff6b9a',
    bio: 'Flew patrols in the Gravewell during the Collapse Years, where slow pilots fell into stars. Turns faster than anyone alive and has never had patience for long hauls.',
    pros: ['Turns 35% faster', 'Boost 30% stronger'],
    cons: ['Cruise 15% slower'],
    modifiers: { ...base, turn: 1.35, boost: 1.3, cruise: 0.85 },
  },
  {
    id: 'hauler',
    name: 'Marrow Teague',
    title: 'Deepline Hauler',
    faction: 'Deepline Freight',
    color: '#ffb35c',
    bio: 'Has hauled ore out of the Gravewell for thirty years. Pushes heavy ships like they weigh nothing, and steers them like a cathedral.',
    pros: ['Main engines 25% stronger', 'Thrusters 30% stronger, so braking is quick'],
    cons: ['Turns 20% slower', 'Top speed 10% lower'],
    modifiers: { ...base, thrust: 1.25, rcs: 1.3, turn: 0.8, topSpeed: 0.9 },
  },
  {
    id: 'pathfinder',
    name: 'Ilse Morrow',
    title: 'Veil Pathfinder',
    faction: 'Cartographers of the Veil',
    color: '#7dffb0',
    bio: 'Maps the edges of Driftreach, where the drag thickens and old charts lie. Can hold a cruise right down to the cloud tops that would throw anyone else out.',
    pros: ['Cruise works down to half the usual altitude', 'Cruise 10% faster'],
    cons: ['Boost 35% weaker'],
    modifiers: { ...base, cruiseAltitude: 0.5, cruise: 1.1, boost: 0.65 },
  },
  {
    id: 'engineer',
    name: 'Dax Orrin',
    title: 'Reactor Wright',
    faction: 'Reactor Guild',
    color: '#c38cff',
    bio: 'Builds reactors for the station yards and flies whatever comes off the line. Squeezes extra power out of any core, which keeps power-hungry builds at full thrust.',
    pros: ['Reactors produce 30% more power', 'Thrusters 10% stronger'],
    cons: ['Top speed 5% lower'],
    modifiers: { ...base, power: 1.3, rcs: 1.1, topSpeed: 0.95 },
  },
];

export const DEFAULT_PILOT_CLASS = 'courier';

export const getPilotClass = (id: string | undefined) =>
  PILOT_CLASSES.find(p => p.id === id) ?? PILOT_CLASSES[0];

export const pilotModifiers = (id: string | undefined): PilotModifiers => getPilotClass(id).modifiers;
