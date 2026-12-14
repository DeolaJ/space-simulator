import { getUniverse } from '@/sim/universe';
import { listSystems } from '@/world/generate';
import { fail, route } from '@/server/route';

export const GET = route<{ id: string }>({}, ({ params }) => {
  if (!getUniverse(params.id)) return fail(404, 'Unknown universe');
  return Response.json(listSystems(params.id));
});
