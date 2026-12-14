import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  STARTER_BLUEPRINTS, blueprintSchema, checkBlueprint, computeStats, type Blueprint,
} from '@/sim/blueprint';

// Saved blueprints live in a JSON file. Enough for one server; swap for a
// database when there is more than one.

export interface StoredBlueprint extends Blueprint {
  id: string;
  description?: string;
  author?: string;
  createdAt?: string;
  starter?: boolean;
}

const FILE = path.join(process.env.DATA_DIR ?? path.join(process.cwd(), 'data'), 'blueprints.json');

const readSaved = async (): Promise<StoredBlueprint[]> => {
  try {
    return JSON.parse(await fs.readFile(FILE, 'utf8'));
  } catch {
    return [];
  }
};

const starters: StoredBlueprint[] = STARTER_BLUEPRINTS.map(b => ({ ...b, starter: true }));

export const listBlueprints = async () => [...starters, ...(await readSaved()).reverse()];

export const getBlueprint = async (id: string) =>
  (await listBlueprints()).find(b => b.id === id);

export const withStats = (bp: StoredBlueprint) => ({ ...bp, stats: computeStats(bp), check: checkBlueprint(bp) });

export type SaveResult =
  | { ok: true; blueprint: StoredBlueprint }
  | { ok: false; errors: string[] };

export const saveBlueprint = async (input: unknown, author?: string): Promise<SaveResult> => {
  const parsed = blueprintSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`) };
  const { errors } = checkBlueprint(parsed.data);
  if (errors.length) return { ok: false, errors };

  const blueprint: StoredBlueprint = {
    ...parsed.data,
    id: randomUUID().slice(0, 8),
    author: author?.slice(0, 24),
    createdAt: new Date().toISOString(),
  };
  const saved = await readSaved();
  saved.push(blueprint);
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(saved.slice(-500), null, 2));
  return { ok: true, blueprint };
};
