# Space Simulator

Build a ship from parts, fly it around planets that orbit their star, cruise between worlds, and jump to other universes where gravity, drag and the speed of light are different. Other pilots share the same systems in real time.

![Flying near a planet with another pilot](docs/flight.png)

## Run it

You need Node.js 20 or newer.

    npm install
    npm run dev

Open http://localhost:3000. Pick a callsign, a ship and a destination, then press Launch. Open a second browser window to fly with yourself.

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
      server/    the realtime realm and the blueprint store
      game/      the three.js client: scene, ship models, HUD, controls, hangar
      app/       Next.js pages and API routes

**One simulation, two places.** The server steps every ship at 60 Hz and sends each system a snapshot 20 times a second. The browser runs the same code to predict your own ship, so controls respond instantly. When a snapshot arrives the browser takes the server's position and replays the inputs the server has not seen yet. Other ships are drawn slightly in the past and smoothed between snapshots.

**Big distances.** Positions are 64-bit in the simulation. Each ship stores its position relative to the planet it is near, or the star. The renderer draws everything relative to your ship and uses a logarithmic depth buffer, so a cockpit and a planet thousands of kilometres away render in the same frame without jitter.

**Nothing to store for the universe.** Systems are generated from seeds. The server and every browser build identical systems from a universe id and a system number.

## API

| Method | Path | What it returns |
| --- | --- | --- |
| GET | `/api/health` | Server status |
| GET | `/api/universes` | Universes and their physics |
| GET | `/api/universes/:id/systems` | Systems in a universe, with galaxy positions |
| GET | `/api/universes/:id/systems/:index` | A full system: star, planets, orbits, station |
| GET | `/api/parts` | The part catalogue |
| GET | `/api/blueprints` | Starter and saved ships, with stats and warnings |
| POST | `/api/blueprints` | Save a ship. Body: `{ name, parts, author? }`. Returns 422 with errors if it cannot fly |
| GET | `/api/blueprints/:id` | One ship |
| GET | `/api/realm` | Who is online and where |
| WS | `/ws` | The realtime game. Message types are in `src/sim/protocol.ts` |

## Deploy

The game needs a server that keeps WebSockets open, so use a host that runs long-lived Node processes, such as Fly.io, Railway or Render. Serverless hosts will serve the pages but not the game.

    docker build -t space-simulator .
    docker run -p 3000:3000 -v space-data:/data space-simulator

Saved ships go to `blueprints.json` in `DATA_DIR` (default `./data`). Mount a volume there to keep them.

## Tests

    npm test
    npm run typecheck

## Roadmap

See [docs/PLAN.md](docs/PLAN.md).
