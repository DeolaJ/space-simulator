import { getPilot, publicPilot } from '@/server/pilots';
import { listBlueprints, withStats } from '@/server/blueprints';
import { fail, route } from '@/server/route';

export const dynamic = 'force-dynamic';

// A pilot's public profile and the ships they have built
export const GET = route<{ id: string }>({}, async ({ params }) => {
  const pilot = await getPilot(params.id);
  if (!pilot) return fail(404, 'Unknown pilot');
  const ships = (await listBlueprints()).filter(b => b.pilotId === pilot.id).map(withStats);
  return Response.json({ ...publicPilot(pilot), ships });
});
