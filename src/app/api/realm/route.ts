import { realmStatus } from '@/server/realm-status';
import { route } from '@/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({}, () => Response.json(realmStatus()));
