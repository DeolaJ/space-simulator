import { realmStatus } from '@/server/realm-status';

export const dynamic = 'force-dynamic';

export const GET = () => Response.json(realmStatus());
