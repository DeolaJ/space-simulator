import { computeStats, type Blueprint, type ShipStats } from '@/sim/blueprint';
import {
  SIM_DT, spawnState, stepShip, worldPosition, type Environment, type ShipInput, type ShipState,
} from '@/sim/flight';
import { lerpVec, slerp } from '@/sim/math';
import type { PlayerInfo, ServerMessage } from '@/sim/protocol';
import { getUniverse } from '@/sim/universe';
import { getSystem } from '@/world/generate';
import { realmUrl } from '@/lib/config';

// Runs the player's ship. Online, the ship is predicted locally with the same
// simulation the server runs, then corrected whenever a snapshot arrives by
// replaying the inputs the server has not seen yet. Offline, the local
// simulation is the whole game.

export interface Other {
  info: PlayerInfo;
  stats: ShipStats;
  snaps: { time: number; state: ShipState }[];
  state?: ShipState;
}

export type Status = 'connecting' | 'online' | 'offline';

const INTERP_DELAY = 0.12;

export class GameSession {
  universe: string;
  system: number;
  env: Environment;
  stats: ShipStats;
  state: ShipState;
  status: Status = 'connecting';
  playerId?: string;
  others = new Map<string, Other>();
  error?: string;
  onChange?: () => void;
  onMessage?: (text: string) => void;

  private ws?: WebSocket;
  private seq = 0;
  private pending: { seq: number; input: ShipInput }[] = [];
  private outbox: { seq: number; input: ShipInput }[] = [];
  private accumulator = 0;
  private localTime = 0;
  private serverTime = 0;
  private serverTimeAt = 0;

  constructor(
    readonly name: string,
    readonly color: string,
    readonly blueprint: Blueprint,
    readonly pilotClass: string,
    private readonly token: string | null,
    universe: string,
    system: number,
    online: boolean,
  ) {
    this.universe = universe;
    this.system = system;
    this.env = this.makeEnv(universe, system);
    this.stats = computeStats(blueprint, pilotClass);
    this.state = spawnState(this.env);
    this.online = online;
    if (!online) this.status = 'offline';
  }

  private online: boolean;

  start() {
    if (this.online && !this.ws && this.status === 'connecting') this.connect();
  }

  private makeEnv(universe: string, system: number): Environment {
    return { system: getSystem(universe, system), rules: getUniverse(universe)!.rules };
  }

  get time() {
    if (this.status !== 'online') return this.localTime;
    return this.serverTime + (performance.now() - this.serverTimeAt) / 1000;
  }

  private connect() {
    const ws = new WebSocket(realmUrl());
    this.ws = ws;
    const giveUp = setTimeout(() => {
      if (this.ws === ws && this.status === 'connecting') this.goOffline('Could not reach the server, flying offline');
    }, 4000);
    ws.onopen = () => {
      ws.send(JSON.stringify({
        type: 'hello', name: this.name, color: this.color, blueprint: this.blueprint,
        universe: this.universe, system: this.system, pilotClass: this.pilotClass,
        ...(this.token ? { token: this.token } : {}),
      }));
    };
    ws.onmessage = e => this.receive(JSON.parse(e.data));
    ws.onclose = () => {
      clearTimeout(giveUp);
      if (this.ws === ws) this.goOffline('Lost the connection, flying offline');
    };
  }

  private goOffline(message: string) {
    this.localTime = this.time;
    this.status = 'offline';
    this.others.clear();
    this.ws = undefined;
    this.onMessage?.(message);
    this.onChange?.();
  }

  private receive(msg: ServerMessage) {
    switch (msg.type) {
      case 'welcome': {
        this.status = 'online';
        this.playerId = msg.id;
        this.universe = msg.universe;
        this.system = msg.system;
        this.env = this.makeEnv(msg.universe, msg.system);
        this.state = msg.state;
        this.pending = [];
        this.serverTime = msg.time;
        this.serverTimeAt = performance.now();
        this.others.clear();
        for (const p of msg.players) if (p.id !== msg.id) this.addOther(p);
        this.onChange?.();
        break;
      }
      case 'joined':
        if (msg.player.id !== this.playerId) {
          this.addOther(msg.player);
          this.onMessage?.(`${msg.player.name} arrived`);
          this.onChange?.();
        }
        break;
      case 'left': {
        const other = this.others.get(msg.id);
        if (other) {
          this.others.delete(msg.id);
          this.onMessage?.(`${other.info.name} left`);
          this.onChange?.();
        }
        break;
      }
      case 'snapshot':
        this.serverTime = msg.time;
        this.serverTimeAt = performance.now();
        for (const ship of msg.ships) {
          if (ship.id === this.playerId) this.reconcile(ship.state, msg.ack, msg.time);
          else {
            const other = this.others.get(ship.id);
            if (other) {
              other.snaps.push({ time: msg.time, state: ship.state });
              if (other.snaps.length > 20) other.snaps.shift();
            }
          }
        }
        break;
      case 'error':
        this.error = msg.message;
        this.onMessage?.(msg.message);
        this.onChange?.();
        break;
    }
  }

  private addOther(info: PlayerInfo) {
    this.others.set(info.id, { info, stats: computeStats(info.blueprint, info.pilotClass), snaps: [] });
  }

  private reconcile(server: ShipState, ack: number, time: number) {
    this.pending = this.pending.filter(p => p.seq > ack);
    let state = server;
    let t = time;
    for (const p of this.pending) {
      state = stepShip(state, p.input, this.stats, this.env, t);
      t += SIM_DT;
    }
    this.state = state;
  }

  // Called every frame with the real time that passed
  update(dt: number, read: (dt: number) => ShipInput) {
    if (this.status === 'connecting') return;
    this.accumulator = Math.min(this.accumulator + dt, 0.25);
    let t = this.time;
    while (this.accumulator >= SIM_DT) {
      this.accumulator -= SIM_DT;
      const input = read(SIM_DT);
      this.state = stepShip(this.state, input, this.stats, this.env, t);
      t += SIM_DT;
      if (this.status === 'online') {
        const item = { seq: this.seq++, input };
        this.pending.push(item);
        this.outbox.push(item);
      } else {
        this.localTime += SIM_DT;
      }
    }
    if (this.outbox.length && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'input', inputs: this.outbox.splice(0, 30) }));
    }
    if (this.pending.length > 240) this.pending.splice(0, this.pending.length - 240);
    this.interpolateOthers();
  }

  private interpolateOthers() {
    const renderTime = this.time - INTERP_DELAY;
    for (const other of this.others.values()) {
      const snaps = other.snaps;
      if (!snaps.length) continue;
      let i = snaps.length - 1;
      while (i > 0 && snaps[i - 1].time > renderTime) i--;
      const b = snaps[i];
      const a = snaps[Math.max(0, i - 1)];
      if (a === b || a.state.frame !== b.state.frame || renderTime >= b.time) {
        other.state = b.state;
        continue;
      }
      const k = Math.max(0, Math.min(1, (renderTime - a.time) / (b.time - a.time)));
      other.state = {
        ...b.state,
        pos: lerpVec(a.state.pos, b.state.pos, k),
        rot: slerp(a.state.rot, b.state.rot, k),
        throttle: a.state.throttle + (b.state.throttle - a.state.throttle) * k,
      };
    }
  }

  worldPosition(state = this.state) {
    return worldPosition(this.env, state, this.time);
  }

  jump(universe: string, system: number) {
    if (!this.stats.canCruise) {
      this.onMessage?.('This ship needs a cruise drive to jump');
      return false;
    }
    if (this.status === 'online') {
      this.ws?.send(JSON.stringify({ type: 'jump', universe, system }));
    } else {
      this.universe = universe;
      this.system = system;
      this.env = this.makeEnv(universe, system);
      this.state = spawnState(this.env);
      this.onChange?.();
    }
    return true;
  }

  respawn() {
    if (this.status === 'online') this.ws?.send(JSON.stringify({ type: 'respawn' }));
    else this.state = spawnState(this.env);
  }

  dispose() {
    const ws = this.ws;
    this.ws = undefined;
    ws?.close();
    if (this.online && this.status !== 'offline') this.status = 'connecting';
  }
}
