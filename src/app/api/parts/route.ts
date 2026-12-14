import { PARTS, CELL_SIZE } from '@/sim/parts';
import { route } from '@/server/route';

export const GET = route({}, () => Response.json({ cellSize: CELL_SIZE, parts: PARTS }));
