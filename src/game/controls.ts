import { clamp } from '@/sim/math';
import type { ShipInput } from '@/sim/flight';

// Keyboard controls. Throttle is a lever: W and S move it and it stays where
// you leave it. Everything else applies while the key is held.

export const CONTROLS: [string, string][] = [
  ['W / S', 'Throttle up / down'],
  ['X', 'Throttle to zero'],
  ['A / D', 'Yaw left / right'],
  ['↑ / ↓', 'Pitch up / down'],
  ['Q / E', 'Roll left / right'],
  ['R / F', 'Strafe up / down'],
  ['Shift', 'Boost'],
  ['C', 'Cruise on / off'],
  ['V', 'Flight assist on / off'],
  ['T', 'Next target'],
  ['J', 'Jump map'],
  ['B', 'Back to the station'],
  ['H', 'Show / hide controls'],
];

export class Controls {
  private keys = new Set<string>();
  throttle = 0;
  assist = true;
  cruise = false;
  private onAction: (action: string) => void;

  constructor(onAction: (action: string) => void) {
    this.onAction = onAction;
  }

  attach() {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', this.clear);
  }

  dispose() {
    window.removeEventListener('keydown', this.down);
    window.removeEventListener('keyup', this.up);
    window.removeEventListener('blur', this.clear);
  }

  private down = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) e.preventDefault();
    if (!e.repeat) {
      if (key === 'v') this.assist = !this.assist;
      if (key === 'c') this.cruise = !this.cruise;
      if (key === 'x') this.throttle = 0;
      if (['t', 'j', 'b', 'h', 'Escape'].includes(key)) this.onAction(key);
    }
    this.keys.add(key);
  };

  private up = (e: KeyboardEvent) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    this.keys.delete(key);
    if (key === 'Shift') this.keys.delete('Shift');
  };

  private clear = () => this.keys.clear();

  private axis(plus: string[], minus: string[]) {
    return (plus.some(k => this.keys.has(k)) ? 1 : 0) - (minus.some(k => this.keys.has(k)) ? 1 : 0);
  }

  read(dt: number): ShipInput {
    this.throttle = clamp(this.throttle + this.axis(['w'], ['s']) * dt * 0.8, -1, 1);
    // Snap to zero when passing through it, so it is easy to stop
    if (Math.abs(this.throttle) < 0.02 && !this.keys.has('w') && !this.keys.has('s')) this.throttle = 0;
    return {
      thrust: this.throttle,
      strafeX: 0,
      strafeY: this.axis(['r'], ['f']),
      pitch: this.axis(['ArrowUp', 'i'], ['ArrowDown', 'k']),
      yaw: this.axis(['a', 'ArrowLeft'], ['d', 'ArrowRight']),
      roll: this.axis(['q'], ['e']),
      boost: this.keys.has('Shift'),
      assist: this.assist,
      cruise: this.cruise,
    };
  }
}
