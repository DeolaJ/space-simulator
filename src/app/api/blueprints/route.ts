import { listBlueprints, saveBlueprint, withStats } from '@/server/blueprints';

export const dynamic = 'force-dynamic';

export const GET = async () => Response.json((await listBlueprints()).map(withStats));

export const POST = async (req: Request) => {
  let body: { name?: unknown; parts?: unknown; author?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ errors: ['The body must be JSON'] }, { status: 400 });
  }
  const result = await saveBlueprint(
    { name: body.name, parts: body.parts },
    typeof body.author === 'string' ? body.author : undefined,
  );
  if (!result.ok) return Response.json({ errors: result.errors }, { status: 422 });
  return Response.json(withStats(result.blueprint), { status: 201 });
};
