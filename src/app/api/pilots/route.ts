import { createPilot, pilotInputSchema, publicPilot } from '@/server/pilots';
import { route } from '@/server/route';
import { LIMITS } from '@/server/security';

export const dynamic = 'force-dynamic';

// Creates a pilot. The token in the response is shown once; the client keeps it.
export const POST = route({ body: pilotInputSchema, limit: LIMITS.createPilot }, async ({ body }) => {
  const { pilot, token } = await createPilot(body);
  return Response.json({ pilot: publicPilot(pilot), token }, { status: 201 });
});
