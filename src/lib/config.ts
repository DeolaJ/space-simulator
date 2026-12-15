// Where the browser finds the API and the realtime server. Both default to the
// same origin as the page; set NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL to
// point at a separate deployment.

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '/api';

export const API_TIMEOUT_MS = 10_000;

export const realmUrl = () => {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${location.host}/ws`;
};
