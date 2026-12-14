import { route } from '@/server/route';

export const GET = route({}, () => Response.json({ ok: true, time: new Date().toISOString() }));
