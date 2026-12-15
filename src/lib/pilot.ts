import { DEFAULT_PILOT_CLASS } from '@/sim/pilots';
import { api, tokenStore, type PilotProfile } from './api';

// Makes sure the browser has a pilot on the server, creating one on first visit

export const PILOT_COLORS = ['#5fd4ff', '#ff8a5c', '#7dffb0', '#ffd25c', '#c38cff', '#ff6b9a'];

const randomName = () => `Pilot-${Math.floor(Math.random() * 900 + 100)}`;

export const ensurePilot = async (): Promise<PilotProfile> => {
  if (tokenStore.get()) {
    try {
      return await api.pilots.me();
    } catch {
      // the token was refused and cleared; make a fresh pilot below
    }
  }
  const { pilot, token } = await api.pilots.create({
    name: randomName(),
    color: PILOT_COLORS[Math.floor(Math.random() * PILOT_COLORS.length)],
    pilotClass: DEFAULT_PILOT_CLASS,
  });
  tokenStore.set(token);
  return pilot;
};
