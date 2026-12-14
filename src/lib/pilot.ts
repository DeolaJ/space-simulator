// The pilot's callsign and colour, kept in the browser between visits

export interface Pilot {
  name: string;
  color: string;
}

const KEY = 'pilot';
const COLORS = ['#5fd4ff', '#ff8a5c', '#7dffb0', '#ffd25c', '#c38cff', '#ff6b9a'];

export const loadPilot = (): Pilot => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved?.name && /^#[0-9a-f]{6}$/i.test(saved.color)) return saved;
  } catch {
    // fall through to a fresh pilot
  }
  return { name: `Pilot-${Math.floor(Math.random() * 900 + 100)}`, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
};

export const savePilot = (pilot: Pilot) => localStorage.setItem(KEY, JSON.stringify(pilot));

export const PILOT_COLORS = COLORS;
