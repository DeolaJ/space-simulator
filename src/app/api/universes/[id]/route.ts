import { getUniverse } from '@/sim/universe';
import { fail, route } from '@/server/route';

export const GET = route<{ id: string }>({}, ({ params }) => {
  const universe = getUniverse(params.id);
  return universe ? Response.json(universe) : fail(404, 'Unknown universe');
});
