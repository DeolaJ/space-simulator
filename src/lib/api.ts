import axios, { AxiosError } from 'axios';
import type { Blueprint, BlueprintCheck, ShipStats } from '@/sim/blueprint';
import type { Universe } from '@/sim/universe';
import type { StarSystem } from '@/sim/system';
import type { PartSpec } from '@/sim/parts';
import type { SystemSummary } from '@/world/generate';
import type { RealmStatus } from '@/server/realm-status';
import type { PilotStats } from '@/server/pilots';
import { API_BASE_URL, API_TIMEOUT_MS } from './config';

// One axios instance for every API call. It adds the pilot's token, and turns
// failures into ApiError with the server's messages.

const TOKEN_KEY = 'pilot-token';

export const tokenStore = {
  get: () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(readonly status: number, readonly errors: string[]) {
    super(errors[0] ?? 'Request failed');
  }
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  headers: { 'content-type': 'application/json' },
});

http.interceptors.request.use(config => {
  const token = tokenStore.get();
  if (token) config.headers.set('authorization', `Bearer ${token}`);
  return config;
});

http.interceptors.response.use(
  response => response,
  (error: AxiosError<{ errors?: string[] }>) => {
    const status = error.response?.status ?? 0;
    // A token the server no longer knows is useless; drop it so a new pilot can be made
    if (status === 401) tokenStore.clear();
    const errors = error.response?.data?.errors
      ?? [status === 0 ? 'Could not reach the server' : error.message];
    return Promise.reject(new ApiError(status, errors));
  },
);

export interface PilotProfile {
  id: string;
  name: string;
  color: string;
  pilotClass: string;
  createdAt: string;
  lastSeen: string;
  location?: { universe: string; system: number };
  stats: PilotStats;
  role?: 'pilot' | 'admin';
}

export interface ShipEntry extends Blueprint {
  id: string;
  role?: string;
  description?: string;
  pros?: string[];
  cons?: string[];
  author?: string;
  pilotId?: string;
  starter?: boolean;
  stats: ShipStats;
  check: BlueprintCheck;
}

type PilotInput = { name: string; color: string; pilotClass: string };

const data = <T,>(p: Promise<{ data: T }>) => p.then(r => r.data);

export const api = {
  universes: {
    list: () => data<Universe[]>(http.get('/universes')),
    get: (id: string) => data<Universe>(http.get(`/universes/${encodeURIComponent(id)}`)),
    systems: (id: string) => data<SystemSummary[]>(http.get(`/universes/${encodeURIComponent(id)}/systems`)),
    system: (id: string, index: number) => data<StarSystem>(http.get(`/universes/${encodeURIComponent(id)}/systems/${index}`)),
  },
  parts: {
    list: () => data<{ cellSize: number; parts: PartSpec[] }>(http.get('/parts')),
  },
  blueprints: {
    list: (pilot?: string) => data<ShipEntry[]>(http.get('/blueprints', { params: pilot ? { pilot } : undefined })),
    get: (id: string) => data<ShipEntry>(http.get(`/blueprints/${encodeURIComponent(id)}`)),
    create: (bp: Blueprint) => data<ShipEntry>(http.post('/blueprints', bp)),
    update: (id: string, bp: Blueprint) => data<ShipEntry>(http.put(`/blueprints/${encodeURIComponent(id)}`, bp)),
    remove: (id: string) => http.delete(`/blueprints/${encodeURIComponent(id)}`).then(() => undefined),
  },
  pilots: {
    create: (input: PilotInput) => data<{ pilot: PilotProfile; token: string }>(http.post('/pilots', input)),
    me: () => data<PilotProfile>(http.get('/pilots/me')),
    update: (changes: Partial<PilotInput>) => data<PilotProfile>(http.patch('/pilots/me', changes)),
    get: (id: string) => data<PilotProfile & { ships: ShipEntry[] }>(http.get(`/pilots/${encodeURIComponent(id)}`)),
  },
  realm: {
    status: () => data<RealmStatus>(http.get('/realm')),
  },
};
