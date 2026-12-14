import { createServer } from 'node:http';
import { parse } from 'node:url';
import next from 'next';
import { WebSocketServer } from 'ws';
import { Realm } from './src/server/realm';
import { clientIp, isAllowedOrigin } from './src/server/security';

// One process serves the Next.js app, its API routes and the realtime realm on /ws

const dev = process.env.NODE_ENV !== 'production';
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? '0.0.0.0';
const MAX_SOCKETS_PER_IP = 8;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const realm = new Realm();
realm.start();

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
const socketsPerIp = new Map<string, number>();

// Record the real socket address, replacing anything the client sent
const stampClientIp = (req: import('node:http').IncomingMessage) => {
  req.headers['x-client-ip'] = req.socket.remoteAddress ?? 'unknown';
};

const server = createServer((req, res) => {
  stampClientIp(req);
  handle(req, res, parse(req.url ?? '/', true));
});
const upgrade = app.getUpgradeHandler();

server.on('upgrade', (req, socket, head) => {
  if (parse(req.url ?? '/').pathname !== '/ws') {
    upgrade(req, socket, head); // hot reload in development
    return;
  }
  stampClientIp(req);
  const headers = new Headers(Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as [string, string]] : [])));
  const ip = clientIp(headers);
  const open = socketsPerIp.get(ip) ?? 0;
  if (!isAllowedOrigin(req.headers.origin, req.headers.host) || open >= MAX_SOCKETS_PER_IP) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, ws => {
    socketsPerIp.set(ip, open + 1);
    ws.on('close', () => {
      const left = (socketsPerIp.get(ip) ?? 1) - 1;
      if (left <= 0) socketsPerIp.delete(ip);
      else socketsPerIp.set(ip, left);
    });
    realm.connect(ws);
  });
});

server.listen(port, hostname, () => {
  console.log(`Ready on http://localhost:${port}`);
});
