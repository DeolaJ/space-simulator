import { blueprintSchema } from '@/sim/blueprint';
import { listBlueprints, saveBlueprint, withStats } from '@/server/blueprints';
import { fail, pilotRoute, route } from '@/server/route';

export const dynamic = 'force-dynamic';

// GET /api/blueprints?pilot=<id> lists one pilot's ships
export const GET = route({}, async ({ req }) => {
  const pilot = new URL(req.url).searchParams.get('pilot');
  const all = await listBlueprints();
  return Response.json((pilot ? all.filter(b => b.pilotId === pilot) : all).map(withStats));
});

export const POST = pilotRoute({ body: blueprintSchema }, async ({ pilot, body }) => {
  const result = await saveBlueprint(body, pilot);
  if (!result.ok) return fail(result.status, ...result.errors);
  return Response.json(withStats(result.blueprint), { status: 201 });
});
