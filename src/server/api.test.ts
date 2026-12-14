import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { STARTER_BLUEPRINTS } from '@/sim/blueprint';

// Calls the route handlers directly, with saved data going to a temporary folder
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'space-sim-'));

const pilots = await import('@/app/api/pilots/route');
const me = await import('@/app/api/pilots/me/route');
const profile = await import('@/app/api/pilots/[id]/route');
const blueprints = await import('@/app/api/blueprints/route');
const blueprint = await import('@/app/api/blueprints/[id]/route');
const { recordFlight } = await import('./pilots');

const url = 'http://test.local/api';
let ip = 0;
const json = (body: unknown, token?: string, method = 'POST', headers: Record<string, string> = {}) => new Request(url, {
  method,
  headers: {
    'content-type': 'application/json',
    'x-client-ip': `10.0.0.${++ip}`,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...headers,
  },
  body: JSON.stringify(body),
});
const auth = (token: string, method = 'GET') => new Request(url, { method, headers: { authorization: `Bearer ${token}` } });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const ship = { name: 'Test ship', parts: STARTER_BLUEPRINTS[0].parts };

const newPilot = async (name: string) => {
  const res = await pilots.POST(json({ name, color: '#5fd4ff' }));
  expect(res.status).toBe(201);
  return res.json() as Promise<{ pilot: { id: string; name: string }; token: string }>;
};

describe('pilots API', () => {
  it('creates a pilot and hides the token hash', async () => {
    const { pilot, token } = await newPilot('Ada');
    expect(token.length).toBeGreaterThan(20);
    expect(pilot).not.toHaveProperty('tokenHash');
  });

  it('rejects a bad callsign', async () => {
    const res = await pilots.POST(json({ name: '', color: 'red' }));
    expect(res.status).toBe(422);
  });

  it('returns the signed-in pilot and lets them rename', async () => {
    const { token } = await newPilot('Bo');
    expect((await me.GET(auth('wrong'))).status).toBe(401);
    const renamed = await me.PATCH(json({ name: 'Bo Prime' }, token, 'PATCH'));
    expect((await renamed.json()).name).toBe('Bo Prime');
    expect((await (await me.GET(auth(token))).json()).name).toBe('Bo Prime');
  });

  it('adds flights to the pilot stats', async () => {
    const { pilot, token } = await newPilot('Cy');
    await recordFlight(pilot.id, { universe: 'prime', system: 2, distance: 5000, flightTime: 30, jumped: true });
    await recordFlight(pilot.id, { universe: 'gravewell', system: 1, distance: 1000, flightTime: 10, jumped: false });
    const body = await (await me.GET(auth(token))).json();
    expect(body.stats).toMatchObject({ distance: 6000, flightTime: 40, jumps: 1 });
    expect(body.stats.systemsVisited).toEqual(['prime:2', 'gravewell:1']);
    expect(body.location).toEqual({ universe: 'gravewell', system: 1 });
  });
});

describe('blueprints API', () => {
  let owner: { pilot: { id: string }; token: string };
  let other: { token: string };
  let id: string;

  beforeAll(async () => {
    owner = await newPilot('Owner');
    other = await newPilot('Other');
  });

  it('needs a pilot to save a ship', async () => {
    expect((await blueprints.POST(json(ship))).status).toBe(401);
  });

  it('refuses ships that cannot fly', async () => {
    const res = await blueprints.POST(json({ name: 'Brick', parts: [{ part: 'hull', x: 0, y: 0, z: 0 }] }, owner.token));
    expect(res.status).toBe(422);
    expect((await res.json()).errors).toContain('A ship needs a cockpit');
  });

  it('saves a ship with stats and lists it under the pilot', async () => {
    const res = await blueprints.POST(json(ship, owner.token));
    expect(res.status).toBe(201);
    const body = await res.json();
    id = body.id;
    expect(body.pilotId).toBe(owner.pilot.id);
    expect(body.stats.mass).toBeGreaterThan(0);

    const mine = await (await blueprints.GET(new Request(`${url}/blueprints?pilot=${owner.pilot.id}`))).json();
    expect(mine.map((b: { id: string }) => b.id)).toEqual([id]);
    const shown = await (await profile.GET(new Request(url), params(owner.pilot.id))).json();
    expect(shown.ships).toHaveLength(1);
  });

  it('only lets the owner change or delete a ship', async () => {
    const update = { ...ship, name: 'Renamed' };
    expect((await blueprint.PUT(json(update, other.token, 'PUT'), params(id))).status).toBe(403);
    expect((await blueprint.DELETE(auth(other.token, 'DELETE'), params(id))).status).toBe(403);

    const res = await blueprint.PUT(json(update, owner.token, 'PUT'), params(id));
    expect((await res.json()).name).toBe('Renamed');
    expect((await blueprint.DELETE(auth(owner.token, 'DELETE'), params(id))).status).toBe(204);
    expect((await blueprint.GET(new Request(url), params(id))).status).toBe(404);
  });

  it('keeps starter ships read-only', async () => {
    expect((await blueprint.DELETE(auth(owner.token, 'DELETE'), params('kestrel'))).status).toBe(403);
  });

  it('lets an admin remove anyone\'s ship', async () => {
    const admin = await newPilot('Admin');
    const created = await (await blueprints.POST(json(ship, owner.token))).json();
    expect((await blueprint.DELETE(auth(admin.token, 'DELETE'), params(created.id))).status).toBe(403);
    process.env.ADMIN_PILOT_IDS = admin.pilot.id;
    expect((await blueprint.DELETE(auth(admin.token, 'DELETE'), params(created.id))).status).toBe(204);
    delete process.env.ADMIN_PILOT_IDS;
  });
});

describe('request checks', () => {
  it('refuses writes from another site', async () => {
    const res = await pilots.POST(json({ name: 'Eve', color: '#ff0000' }, undefined, 'POST', {
      origin: 'https://evil.example', host: 'test.local',
    }));
    expect(res.status).toBe(403);
  });

  it('accepts writes from its own site', async () => {
    const res = await pilots.POST(json({ name: 'Local', color: '#ff0000' }, undefined, 'POST', {
      origin: 'http://test.local', host: 'test.local',
    }));
    expect(res.status).toBe(201);
  });

  it('rate limits pilot creation per address', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i++) {
      const res = await pilots.POST(json({ name: `Spam ${i}`, color: '#ff0000' }, undefined, 'POST', { 'x-client-ip': '10.9.9.9' }));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every(s => s === 201)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
  });

  it('rejects oversized and malformed bodies', async () => {
    const { token } = await newPilot('Big');
    const huge = { name: 'x', parts: Array.from({ length: 5000 }, () => ({ part: 'hull', x: 0, y: 0, z: 0 })) };
    expect((await blueprints.POST(json(huge, token))).status).toBe(413);
    const bad = new Request(url, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: '{not json' });
    expect((await blueprints.POST(bad)).status).toBe(400);
  });
});
