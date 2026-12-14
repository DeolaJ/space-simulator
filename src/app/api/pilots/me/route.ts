import { pilotInputSchema, publicPilot, updatePilot } from '@/server/pilots';
import { can, roleOf } from '@/server/policy';
import { fail, pilotRoute } from '@/server/route';

export const dynamic = 'force-dynamic';

export const GET = pilotRoute({}, ({ pilot }) =>
  Response.json({ ...publicPilot(pilot), role: roleOf(pilot) }));

export const PATCH = pilotRoute({ body: pilotInputSchema.partial() }, async ({ pilot, body }) => {
  const decision = can(pilot, 'pilot:update', pilot);
  if (!decision.ok) return fail(decision.status, decision.reason);
  return Response.json(publicPilot(await updatePilot(pilot, body)));
});
