import { getSystem } from '@/world/generate';

export const GET = async (_req: Request, { params }: { params: Promise<{ id: string; index: string }> }) => {
  const { id, index } = await params;
  try {
    return Response.json(getSystem(id, Number(index)));
  } catch {
    return Response.json({ error: 'Unknown system' }, { status: 404 });
  }
};
