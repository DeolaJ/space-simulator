import { randomUUID } from 'node:crypto';
import {
  STARTER_BLUEPRINTS, checkBlueprint, computeStats, type Blueprint,
} from '@/sim/blueprint';
import { can } from './policy';
import { collection } from './db';
import type { PilotRecord } from './pilots';

export interface StoredBlueprint extends Blueprint {
  id: string;
  description?: string;
  author?: string;
  pilotId?: string;
  createdAt?: string;
  updatedAt?: string;
  starter?: boolean;
}

const saved = collection<StoredBlueprint>('blueprints');
const starters: StoredBlueprint[] = STARTER_BLUEPRINTS.map(b => ({ ...b, starter: true }));

const newestFirst = (a: StoredBlueprint, b: StoredBlueprint) =>
  (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? '');

export const listBlueprints = async () => [...starters, ...(await saved.all()).sort(newestFirst)];

export const getBlueprint = async (id: string) =>
  starters.find(b => b.id === id) ?? (await saved.get(id));

export const withStats = (bp: StoredBlueprint) => ({ ...bp, stats: computeStats(bp), check: checkBlueprint(bp) });

export type SaveResult =
  | { ok: true; blueprint: StoredBlueprint }
  | { ok: false; status: number; errors: string[] };

const flightErrors = (bp: Blueprint): SaveResult | null => {
  const { errors } = checkBlueprint(bp);
  return errors.length ? { ok: false, status: 422, errors } : null;
};

export const saveBlueprint = async (bp: Blueprint, pilot: PilotRecord): Promise<SaveResult> => {
  const decision = can(pilot, 'blueprint:create');
  if (!decision.ok) return { ok: false, status: decision.status, errors: [decision.reason] };
  const problem = flightErrors(bp);
  if (problem) return problem;
  const blueprint: StoredBlueprint = {
    name: bp.name,
    parts: bp.parts,
    id: randomUUID().slice(0, 8),
    author: pilot.name,
    pilotId: pilot.id,
    createdAt: new Date().toISOString(),
  };
  return { ok: true, blueprint: await saved.put(blueprint) };
};

export const updateBlueprint = async (id: string, bp: Blueprint, pilot: PilotRecord): Promise<SaveResult> => {
  const existing = await getBlueprint(id);
  const decision = can(pilot, 'blueprint:update', existing);
  if (!decision.ok) return { ok: false, status: decision.status, errors: [decision.reason] };
  const problem = flightErrors(bp);
  if (problem) return problem;
  const blueprint = { ...existing!, name: bp.name, parts: bp.parts, updatedAt: new Date().toISOString() };
  return { ok: true, blueprint: await saved.put(blueprint) };
};

export const deleteBlueprint = async (id: string, pilot: PilotRecord) => {
  const existing = await getBlueprint(id);
  const decision = can(pilot, 'blueprint:delete', existing);
  if (!decision.ok) return { ok: false as const, status: decision.status, errors: [decision.reason] };
  await saved.remove(id);
  return { ok: true as const };
};
