import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { collection } from './db';

// Pilots are lightweight accounts: the browser keeps a secret token and sends it
// as a bearer token. Enough to own ships and keep progress until real sign-in.

export const pilotInputSchema = z.object({
  name: z.string().trim().min(1).max(24),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export interface PilotStats {
  distance: number;   // metres flown
  flightTime: number; // seconds in the cockpit
  jumps: number;
  systemsVisited: string[];
}

export interface PilotRecord {
  id: string;
  name: string;
  color: string;
  tokenHash: string;
  createdAt: string;
  lastSeen: string;
  location?: { universe: string; system: number };
  stats: PilotStats;
}

const pilots = collection<PilotRecord>('pilots');
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const publicPilot = ({ tokenHash: _secret, ...rest }: PilotRecord) => rest;

export const createPilot = async (input: z.infer<typeof pilotInputSchema>) => {
  const token = randomBytes(24).toString('base64url');
  const now = new Date().toISOString();
  const pilot: PilotRecord = {
    id: randomUUID().slice(0, 8),
    ...input,
    tokenHash: hashToken(token),
    createdAt: now,
    lastSeen: now,
    stats: { distance: 0, flightTime: 0, jumps: 0, systemsVisited: [] },
  };
  await pilots.put(pilot);
  return { pilot, token };
};

export const getPilot = (id: string) => pilots.get(id);

export const pilotForToken = async (token: string | undefined | null) => {
  if (!token) return undefined;
  const hash = hashToken(token);
  return (await pilots.all()).find(p => p.tokenHash === hash);
};

export const pilotFromRequest = (req: Request) => {
  const header = req.headers.get('authorization') ?? '';
  return pilotForToken(header.startsWith('Bearer ') ? header.slice(7) : undefined);
};

export const updatePilot = async (pilot: PilotRecord, changes: Partial<z.infer<typeof pilotInputSchema>>) =>
  pilots.put({ ...pilot, ...changes, lastSeen: new Date().toISOString() });

// Called by the realm when a pilot leaves a system
export const recordFlight = async (id: string, flight: {
  universe: string; system: number; distance: number; flightTime: number; jumped: boolean;
}) => {
  const pilot = await pilots.get(id);
  if (!pilot) return;
  const key = `${flight.universe}:${flight.system}`;
  await pilots.put({
    ...pilot,
    lastSeen: new Date().toISOString(),
    location: { universe: flight.universe, system: flight.system },
    stats: {
      distance: pilot.stats.distance + flight.distance,
      flightTime: pilot.stats.flightTime + flight.flightTime,
      jumps: pilot.stats.jumps + (flight.jumped ? 1 : 0),
      systemsVisited: pilot.stats.systemsVisited.includes(key)
        ? pilot.stats.systemsVisited
        : [...pilot.stats.systemsVisited, key],
    },
  });
};
