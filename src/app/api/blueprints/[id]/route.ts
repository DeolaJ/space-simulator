import { blueprintSchema, type Blueprint } from '@/sim/blueprint';
import { deleteBlueprint, getBlueprint, updateBlueprint, withStats } from '@/server/blueprints';
import { fail, pilotRoute, route } from '@/server/route';

export const dynamic = 'force-dynamic';

export const GET = route<{ id: string }>({}, async ({ params }) => {
  const blueprint = await getBlueprint(params.id);
  if (!blueprint) return fail(404, 'Unknown blueprint');
  return Response.json(withStats(blueprint));
});

export const PUT = pilotRoute<{ id: string }, Blueprint>(
  { body: blueprintSchema },
  async ({ params, pilot, body }) => {
    const result = await updateBlueprint(params.id, body, pilot);
    if (!result.ok) return fail(result.status, ...result.errors);
    return Response.json(withStats(result.blueprint));
  },
);

export const DELETE = pilotRoute<{ id: string }>({}, async ({ params, pilot }) => {
  const result = await deleteBlueprint(params.id, pilot);
  if (!result.ok) return fail(result.status, ...result.errors);
  return new Response(null, { status: 204 });
});
