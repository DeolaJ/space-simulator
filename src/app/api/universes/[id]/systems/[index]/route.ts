import { getSystem } from '@/world/generate';
import { fail, route } from '@/server/route';

export const GET = route<{ id: string; index: string }>({}, ({ params }) => {
  try {
    return Response.json(getSystem(params.id, Number(params.index)));
  } catch {
    return fail(404, 'Unknown system');
  }
});
