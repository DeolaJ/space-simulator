import { getBlueprint, withStats } from '@/server/blueprints';

export const dynamic = 'force-dynamic';

export const GET = async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const blueprint = await getBlueprint((await params).id);
  if (!blueprint) return Response.json({ error: 'Unknown blueprint' }, { status: 404 });
  return Response.json(withStats(blueprint));
};
