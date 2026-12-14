import { z } from 'zod';
import { blueprintSchema, type Blueprint } from './blueprint';
import type { ShipState } from './flight';

// Messages between the browser and the realm server, sent as JSON over a WebSocket

const axis = z.number().min(-1).max(1);

export const shipInputSchema = z.object({
  thrust: axis, strafeX: axis, strafeY: axis, pitch: axis, yaw: axis, roll: axis,
  boost: z.boolean(), assist: z.boolean(), cruise: z.boolean(),
});

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('hello'),
    name: z.string().trim().min(1).max(24),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    blueprint: blueprintSchema,
    universe: z.string(),
    system: z.number().int().min(0),
    token: z.string().max(100).optional(),
    pilotClass: z.string().max(24).optional(),
  }),
  z.object({
    type: z.literal('input'),
    inputs: z.array(z.object({ seq: z.number().int().min(0), input: shipInputSchema })).max(30),
  }),
  z.object({ type: z.literal('jump'), universe: z.string(), system: z.number().int().min(0) }),
  z.object({ type: z.literal('respawn') }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  pilotClass: string;
  blueprint: Blueprint;
}

export type ServerMessage =
  | { type: 'welcome'; id: string; universe: string; system: number; time: number; players: PlayerInfo[]; state: ShipState }
  | { type: 'joined'; player: PlayerInfo }
  | { type: 'left'; id: string }
  | { type: 'snapshot'; time: number; ack: number; ships: { id: string; state: ShipState }[] }
  | { type: 'error'; message: string };
