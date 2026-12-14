import { create } from 'zustand';

// What the HUD shows. The frame loop writes it about ten times a second.

export interface HudState {
  speed: number;
  throttle: number;
  cruising: boolean;
  assist: boolean;
  cruiseRequested: boolean;
  boost: boolean;
  frameName: string;
  nearestName: string;
  altitude: number;
  targetName: string;
  targetDistance: number;
  targetDir: { x: number; y: number; behind: boolean };
  status: string;
  players: number;
  universeName: string;
  systemName: string;
  power: number;
  canCruise: boolean;
  fps: number;
  messages: { id: number; text: string }[];
  showHelp: boolean;
  showMap: boolean;
  jumping: boolean;
}

export const useHud = create<HudState>(() => ({
  speed: 0,
  throttle: 0,
  cruising: false,
  assist: true,
  cruiseRequested: false,
  boost: false,
  frameName: '',
  nearestName: '',
  altitude: 0,
  targetName: '',
  targetDistance: 0,
  targetDir: { x: 0, y: 0, behind: false },
  status: 'connecting',
  players: 1,
  universeName: '',
  systemName: '',
  power: 1,
  canCruise: false,
  fps: 0,
  messages: [],
  showHelp: true,
  showMap: false,
  jumping: false,
}));

let messageId = 0;
export const pushMessage = (text: string) => {
  const id = ++messageId;
  useHud.setState(s => ({ messages: [...s.messages.slice(-3), { id, text }] }));
  setTimeout(() => useHud.setState(s => ({ messages: s.messages.filter(m => m.id !== id) })), 4000);
};

export const formatDistance = (m: number) => {
  if (!Number.isFinite(m)) return '—';
  if (m < 1000) return `${m.toFixed(0)} m`;
  if (m < 1e6) return `${(m / 1000).toFixed(1)} km`;
  if (m < 1e9) return `${(m / 1000).toFixed(0)} km`;
  return `${(m / 1.496e11).toFixed(3)} AU`;
};

export const formatSpeed = (v: number) => {
  if (v < 1000) return `${v.toFixed(0)} m/s`;
  if (v < 1e6) return `${(v / 1000).toFixed(1)} km/s`;
  return `${(v / 3e8).toFixed(3)} c`;
};
