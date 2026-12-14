// Request checks shared by the API routes and the WebSocket server

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);

// The custom server stamps every request with the socket's address in
// x-client-ip. Behind a proxy (Fly.io, Render) set TRUST_PROXY=1 to use the
// first address in x-forwarded-for instead.
export const clientIp = (headers: Headers) => {
  if (process.env.TRUST_PROXY === '1') {
    const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (forwarded) return forwarded;
  }
  return headers.get('x-client-ip') ?? 'local';
};

// Browsers send Origin on writes. Anything from another site is refused, which
// stops other pages from driving the API with a visitor's browser.
export const isAllowedOrigin = (origin: string | null | undefined, host: string | null | undefined) => {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

// Fixed-window rate limiting kept in memory. Shared through globalThis because
// route handlers and the realm load separate copies of this module.
type Window = { count: number; resetAt: number };
const windows = ((globalThis as { __rateWindows?: Map<string, Window> }).__rateWindows ??= new Map());

export interface Limit {
  name: string;
  max: number;
  windowMs: number;
}

export const takeToken = (key: string, limit: Limit, now = Date.now()) => {
  const id = `${limit.name}:${key}`;
  let w = windows.get(id);
  if (!w || now >= w.resetAt) {
    w = { count: 0, resetAt: now + limit.windowMs };
    windows.set(id, w);
  }
  w.count++;
  if (windows.size > 50_000) {
    for (const [k, v] of windows) if (now >= v.resetAt) windows.delete(k);
  }
  return { ok: w.count <= limit.max, retryAfter: Math.ceil((w.resetAt - now) / 1000) };
};

export const LIMITS = {
  read: { name: 'read', max: 600, windowMs: 60_000 },
  createPilot: { name: 'create-pilot', max: 10, windowMs: 10 * 60_000 },
  write: { name: 'write', max: 30, windowMs: 60_000 },
} satisfies Record<string, Limit>;

export const MAX_BODY_BYTES = 64 * 1024;
