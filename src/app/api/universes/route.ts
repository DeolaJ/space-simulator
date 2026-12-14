import { UNIVERSES } from '@/sim/universe';
import { route } from '@/server/route';

export const GET = route({}, () => Response.json(UNIVERSES));
