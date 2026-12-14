import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { checkBlueprint, computeStats, type Blueprint, type ShipStats } from '@/sim/blueprint';
import {
  IDLE_INPUT, SIM_DT, spawnState, stepShip, type Environment, type ShipInput, type ShipState,
} from '@/sim/flight';
import { clientMessageSchema, type PlayerInfo, type ServerMessage } from '@/sim/protocol';
import { getUniverse } from '@/sim/universe';
import { getPilotClass } from '@/sim/pilots';
import { getSystem } from '@/world/generate';
import { publishRealmStatus } from './realm-status';
import { pilotForToken, recordFlight } from './pilots';
import { length } from '@/sim/math';

// The realm owns the truth. It steps every ship at 60 Hz with the same code the
// browser uses for prediction, and sends a snapshot of each system 20 times a
// second. A room is one star system in one universe.

const SNAPSHOT_MS = 50;
const MAX_QUEUE = 45;

interface Player {
  id: string;
  name: string;
  color: string;
  pilotClass: string;
  blueprint: Blueprint;
  stats: ShipStats;
  socket: WebSocket;
  room?: Room;
  state: ShipState;
  queue: { seq: number; input: ShipInput }[];
  lastInput: ShipInput;
  ack: number;
  pilotId?: string;
  distance: number;
  flightTime: number;
}

class Room {
  readonly players = new Map<string, Player>();
  private slots = 0;

  constructor(readonly universe: string, readonly system: number, readonly env: Environment) {}

  get key() {
    return `${this.universe}:${this.system}`;
  }

  add(player: Player, time: number) {
    player.room = this;
    player.state = spawnState(this.env, this.slots++);
    player.queue = [];
    this.broadcast({ type: 'joined', player: info(player) });
    this.players.set(player.id, player);
    send(player, {
      type: 'welcome',
      id: player.id,
      universe: this.universe,
      system: this.system,
      time,
      players: [...this.players.values()].map(info),
      state: player.state,
    });
  }

  remove(player: Player) {
    this.players.delete(player.id);
    player.room = undefined;
    this.broadcast({ type: 'left', id: player.id });
  }

  step(time: number) {
    for (const p of this.players.values()) {
      const next = p.queue.shift();
      if (next) {
        p.lastInput = next.input;
        p.ack = next.seq;
      }
      p.state = stepShip(p.state, p.lastInput, p.stats, this.env, time);
      p.distance += (p.state.cruising ? p.state.cruiseSpeed : length(p.state.vel)) * SIM_DT;
      p.flightTime += SIM_DT;
    }
  }

  snapshot(time: number) {
    const ships = [...this.players.values()].map(p => ({ id: p.id, state: p.state }));
    for (const p of this.players.values()) send(p, { type: 'snapshot', time, ack: p.ack, ships });
  }

  broadcast(message: ServerMessage) {
    for (const p of this.players.values()) send(p, message);
  }
}

const info = (p: Player): PlayerInfo => ({ id: p.id, name: p.name, color: p.color, pilotClass: p.pilotClass, blueprint: p.blueprint });

const send = (p: Player, message: ServerMessage) => {
  if (p.socket.readyState === p.socket.OPEN) p.socket.send(JSON.stringify(message));
};

export class Realm {
  private rooms = new Map<string, Room>();
  private started = Date.now();
  private steps = 0;
  private timer?: NodeJS.Timeout;

  get time() {
    return this.steps * SIM_DT;
  }

  start() {
    this.timer = setInterval(() => this.tick(), SNAPSHOT_MS);
    publishRealmStatus(() => ({
      players: [...this.rooms.values()].reduce((n, r) => n + r.players.size, 0),
      rooms: [...this.rooms.values()].map(r => ({
        universe: r.universe, system: r.system, players: [...r.players.values()].map(p => p.name),
      })),
    }));
  }

  stop() {
    clearInterval(this.timer);
  }

  private tick() {
    // Catch up on whatever steps are due, so time stays true to the wall clock
    const due = Math.floor((Date.now() - this.started) / 1000 / SIM_DT);
    let budget = 30;
    while (this.steps < due && budget-- > 0) {
      for (const room of this.rooms.values()) room.step(this.time);
      this.steps++;
    }
    if (this.steps < due) this.steps = due;
    for (const room of this.rooms.values()) room.snapshot(this.time);
  }

  private room(universe: string, system: number) {
    const key = `${universe}:${system}`;
    let room = this.rooms.get(key);
    if (!room) {
      const u = getUniverse(universe)!;
      room = new Room(universe, system, { system: getSystem(universe, system), rules: u.rules });
      this.rooms.set(key, room);
    }
    return room;
  }

  private leave(player: Player, jumped = false) {
    const room = player.room;
    if (!room) return;
    if (player.pilotId) {
      recordFlight(player.pilotId, {
        universe: room.universe, system: room.system,
        distance: player.distance, flightTime: player.flightTime, jumped,
      }).catch(() => {});
      player.distance = 0;
      player.flightTime = 0;
    }
    room.remove(player);
    if (room.players.size === 0) this.rooms.delete(room.key);
  }

  connect(socket: WebSocket) {
    let player: Player | undefined;
    const fail = (message: string) => socket.send(JSON.stringify({ type: 'error', message } satisfies ServerMessage));

    // Inputs arrive about 60 times a second; anything far beyond that is abuse
    let budget = 120;
    const refill = setInterval(() => { budget = 120; }, 1000);
    socket.on('close', () => clearInterval(refill));

    socket.on('message', async raw => {
      if (--budget < 0) {
        socket.close(1008, 'Too many messages');
        return;
      }
      let data: unknown;
      try {
        data = JSON.parse(raw.toString());
      } catch {
        return fail('Messages must be JSON');
      }
      const parsed = clientMessageSchema.safeParse(data);
      if (!parsed.success) return fail('Message not understood');
      const msg = parsed.data;

      if (msg.type === 'hello') {
        if (player) return fail('Already joined');
        const universe = getUniverse(msg.universe);
        if (!universe || msg.system >= universe.systemCount) return fail('That system does not exist');
        const { errors } = checkBlueprint(msg.blueprint);
        if (errors.length) return fail(`This ship cannot fly: ${errors[0]}`);
        const pilot = await pilotForToken(msg.token);
        if (player) return;
        // A signed-in pilot flies as the class on their profile
        const pilotClass = getPilotClass(pilot?.pilotClass ?? msg.pilotClass).id;
        player = {
          id: randomUUID().slice(0, 8),
          name: msg.name,
          color: msg.color,
          pilotClass,
          blueprint: msg.blueprint,
          stats: computeStats(msg.blueprint, pilotClass),
          socket,
          state: undefined as unknown as ShipState,
          queue: [],
          lastInput: IDLE_INPUT,
          ack: -1,
          pilotId: pilot?.id,
          distance: 0,
          flightTime: 0,
        };
        this.room(msg.universe, msg.system).add(player, this.time);
        return;
      }

      if (!player) return fail('Say hello first');

      if (msg.type === 'input') {
        for (const item of msg.inputs) if (item.seq > player.ack) player.queue.push(item);
        // A client that runs ahead gets trimmed rather than building up lag
        if (player.queue.length > MAX_QUEUE) player.queue.splice(0, player.queue.length - MAX_QUEUE);
      } else if (msg.type === 'respawn') {
        player.room?.add(player, this.time);
      } else if (msg.type === 'jump') {
        const universe = getUniverse(msg.universe);
        if (!universe || msg.system >= universe.systemCount) return fail('That system does not exist');
        if (!player.stats.canCruise) return fail('A cruise drive is needed to jump');
        this.leave(player, true);
        this.room(msg.universe, msg.system).add(player, this.time);
      }
    });

    socket.on('close', () => {
      if (player) this.leave(player);
    });
  }
}
