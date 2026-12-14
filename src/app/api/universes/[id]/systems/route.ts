import { getUniverse } from '@/sim/universe';
import { listSystems } from '@/world/generate';

export const GET = async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!getUniverse(id)) return Response.json({ error: 'Unknown universe' }, { status: 404 });
  return Response.json(listSystems(id));
};
