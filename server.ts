import { createServer } from 'node:http';
import { parse } from 'node:url';
import next from 'next';
import { WebSocketServer } from 'ws';
import { Realm } from './src/server/realm';

// One process serves the Next.js app, its API routes and the realtime realm on /ws

const dev = process.env.NODE_ENV !== 'production';
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? '0.0.0.0';

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const realm = new Realm();
realm.start();

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
wss.on('connection', socket => realm.connect(socket));

const server = createServer((req, res) => handle(req, res, parse(req.url ?? '/', true)));
const upgrade = app.getUpgradeHandler();

server.on('upgrade', (req, socket, head) => {
  if (parse(req.url ?? '/').pathname === '/ws') {
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
  } else {
    // Hot reload in development
    upgrade(req, socket, head);
  }
});

server.listen(port, hostname, () => {
  console.log(`Ready on http://localhost:${port}`);
});
