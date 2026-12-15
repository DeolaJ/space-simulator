# Space Simulator

Build a ship from parts, fly it around planets that orbit their star, cruise between worlds, and jump to other universes where gravity, drag and the speed of light are different. Other pilots share the same systems in real time.

![Flying near a planet with another pilot](docs/flight.png)

## Run it

You need Node.js 20 or newer.

    npm install
    npm run dev

Open http://localhost:3000. Pick a pilot, a ship and a destination, then press Launch. A pilot account is created for you on the first visit. Open a private window to fly alongside yourself as a second pilot.

![The launch page](docs/launch.png)

For production:

    npm run build
    npm start

## What you can do

- **Fly.** Six degrees of freedom with Newtonian physics. Flight assist holds your speed and stops drift; switch it off with V and you keep whatever momentum you have.
- **Cruise.** Press C above 40 km and throttle up. Cruise speed grows with your distance from the nearest surface, so you cross a system in a minute and slow down on approach without thinking about it.
- **Jump.** Press J for the galaxy map. Pick any system in any of three universes. Each universe has its own physics:
  - **Prime** is balanced.
  - **Gravewell** has gravity two and a half times stronger and a lower speed of light.
  - **Driftreach** has drag, light gravity and very fast cruise.
- **Build.** The hangar lets you attach parts face to face. Mass, thrust, power and the centre of mass come from what you build. Put an engine off-centre and the ship really does pull to one side.
- **Fly together.** Pilots in the same system see each other. The launch page lists who is flying where, with a button to join them.

## Pilots and ships

The story behind them is in [docs/LORE.md](docs/LORE.md). Your pilot changes how every ship flies.

| Pilot | Class | Good at | Weak at |
| --- | --- | --- | --- |
| Ryn Calder | Lane Courier | Cruise 25% faster, top speed 10% higher | Main engines 10% weaker |
| Oska Venn | Aegis Wing Ace | Turns 35% faster, boost 30% stronger | Cruise 15% slower |
| Marrow Teague | Deepline Hauler | Engines 25% and thrusters 30% stronger | Turns 20% slower, top speed 10% lower |
| Ilse Morrow | Veil Pathfinder | Cruise works at half the usual altitude, cruise 10% faster | Boost 35% weaker |
| Dax Orrin | Reactor Wright | Reactors give 30% more power, thrusters 10% stronger | Top speed 5% lower |

| Ship | Role | Strengths | Drawbacks |
| --- | --- | --- | --- |
| Kestrel | Scout | Balanced, has a cruise drive, easy to fly | No cargo |
| Wisp | Interceptor | Highest acceleration for its size, turns on a coin | No cruise drive, so it cannot cruise or jump |
| Mule | Hauler | 30 cargo, cheap | Pulls left under thrust, slow |
| Lancer | Racer | Very fast in a straight line, spare power | Heavy in the turns, long braking |
| Bastion | Freighter | 60 cargo, power for heavy builds | Heaviest starter, wide turns |

![Choosing a pilot](docs/pilots.png)

![The hangar](docs/hangar.png)

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down (stays where you leave it) |
| X | Throttle to zero |
| A / D | Yaw |
| ↑ / ↓ | Pitch |
| Q / E | Roll |
| R / F | Strafe up / down |
| Shift | Boost |
| C | Cruise |
| V | Flight assist |
| T | Next target |
| J | Jump map |
| B | Back to the station |
| H | Show or hide the controls |

## How it is built

One Next.js app. A small custom server (`server.ts`) runs Next.js and a WebSocket game server in the same process, so there is one thing to run and deploy.

    src/
      sim/       the simulation: vector maths, orbits, ship parts and stats, the flight model,
                 the WebSocket message types. Pure TypeScript, shared by browser and server.
      world/     seeded generation of systems, planets, stations and names
      server/    the realtime realm, the JSON store, pilots, ships, permissions and API security
      lib/       the axios API client and its config
      game/      the three.js client: scene, ship models, HUD, controls, hangar
      components/ shared UI pieces
      app/       Next.js pages and API routes

**One simulation, two places.** The server steps every ship at 60 Hz and sends each system a snapshot 20 times a second. The browser runs the same code to predict your own ship, so controls respond instantly. When a snapshot arrives the browser takes the server's position and replays the inputs the server has not seen yet. Other ships are drawn slightly in the past and smoothed between snapshots.

**Big distances.** Positions are 64-bit in the simulation. Each ship stores its position relative to the planet it is near, or the star. The renderer draws everything relative to your ship and uses a logarithmic depth buffer, so a cockpit and a planet thousands of kilometres away render in the same frame without jitter.

**Nothing to store for the universe.** Systems are generated from seeds. The server and every browser build identical systems from a universe id and a system number.

## API

Requests that change something need a pilot token in `Authorization: Bearer <token>`. `POST /api/pilots` returns one. The browser does this for you and keeps the token in local storage.

| Method | Path | Auth | What it does |
| --- | --- | --- | --- |
| GET | `/api/health` | | Server status |
| GET | `/api/universes` | | Universes and their physics |
| GET | `/api/universes/:id` | | One universe |
| GET | `/api/universes/:id/systems` | | Systems in a universe, with galaxy positions |
| GET | `/api/universes/:id/systems/:index` | | A full system: star, planets, orbits, station |
| GET | `/api/parts` | | The part catalogue |
| GET | `/api/blueprints` | | Starter and saved ships with stats. `?pilot=<id>` for one pilot's ships |
| POST | `/api/blueprints` | pilot | Save a ship. Returns 422 with errors if it cannot fly |
| GET | `/api/blueprints/:id` | | One ship |
| PUT | `/api/blueprints/:id` | owner | Change your own ship |
| DELETE | `/api/blueprints/:id` | owner or admin | Delete a ship. Starter ships cannot be changed |
| POST | `/api/pilots` | | Create a pilot. Body: `{ name, color, pilotClass }`. Returns the profile and a token |
| GET | `/api/pilots/me` | pilot | Your profile, stats and role |
| PATCH | `/api/pilots/me` | pilot | Change your name, colour or class |
| GET | `/api/pilots/:id` | | A pilot's public profile and ships |
| GET | `/api/realm` | | Who is online and where |
| WS | `/ws` | | The realtime game. Message types are in `src/sim/protocol.ts` |

Errors come back as `{ "errors": ["..."] }` with a matching status: 400 for bad JSON, 401 without a valid token, 403 for someone else's ship or a cross-site write, 404, 413 for bodies over 64 KB, 422 for failed validation and 429 when a rate limit is hit.

### Security

- Tokens are random and only their SHA-256 hash is stored.
- Every route goes through one wrapper (`src/server/route.ts`) that checks the origin on writes, applies rate limits, checks the token, validates the body with zod and hides internal errors.
- Who can change what is decided in one place, `src/server/policy.ts`.
- The WebSocket server checks the origin, limits connections per address and messages per second, and caps message size.
- Pages are served with a Content Security Policy, `X-Frame-Options: DENY` and related headers.

### Settings

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | Port for pages, API and WebSocket |
| `DATA_DIR` | `./data` | Where pilots and ships are saved |
| `NEXT_PUBLIC_API_URL` | `/api` | Base URL the browser uses for the API |
| `NEXT_PUBLIC_WS_URL` | same host, `/ws` | WebSocket URL for the game |
| `ALLOWED_ORIGINS` | the server's own origin | Comma-separated extra origins allowed to write and connect |
| `TRUST_PROXY` | off | Set to `1` behind a proxy so rate limits use `X-Forwarded-For` |
| `ADMIN_PILOT_IDS` | none | Comma-separated pilot ids that may delete any ship |

## Deploy

The game needs a server that keeps WebSockets open, so use a host that runs long-lived Node processes, such as Fly.io, Railway or Render. Serverless hosts will serve the pages but not the game.

    docker build -t space-simulator .
    docker run -p 3000:3000 -v space-data:/data space-simulator

Pilots and ships are saved as JSON in `DATA_DIR` (default `./data`). Mount a volume there to keep them.

## Tests

    npm test
    npm run typecheck

## Roadmap

See [ROADMAP.md](ROADMAP.md).

## License

MIT. See [LICENSE](LICENSE).
