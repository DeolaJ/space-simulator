import { PARTS, CELL_SIZE } from '@/sim/parts';

export const GET = () => Response.json({ cellSize: CELL_SIZE, parts: PARTS });
