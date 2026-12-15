# Roadmap

What is done and what comes next. Estimates are rough and each section ends with something playable.

## Flight and the universe (done)

- [x] Three universes with their own gravity, drag and speed of light, 120 generated systems between them
- [x] Planets on Keplerian orbits, rings, a station in every system
- [x] Newtonian flight with flight assist, boost, cruise and jumps between systems and universes
- [x] Floating origin and a logarithmic depth buffer so planets and cockpits render together
- [x] Jump map for picking a system in any universe

## Ships and pilots (done)

- [x] Hangar with ten part types; mass, thrust, power, centre of mass and turning come from the build
- [x] Five starter ships (Kestrel, Wisp, Mule, Lancer, Bastion), each with pros and cons
- [x] Five pilot classes with their own strengths and weaknesses that change how any ship flies
- [x] Lore for the realms, factions, pilots and ships in [docs/LORE.md](docs/LORE.md)

## Server and API (done)

- [x] Realm server over WebSockets with server authority, client prediction and smoothing
- [x] REST API for universes, systems, parts, ships, pilots and who is online
- [x] Pilot accounts with bearer tokens, owner-only ship editing and an admin role
- [x] Rate limits, same-origin checks on writes, body size limits, schema validation and security headers
- [x] Axios client with one base URL setting for the whole app
- [x] Pilot stats: distance flown, flight time, jumps and systems visited
- [x] Unit tests for the simulation and the API, CI for typecheck, tests and build, a Dockerfile

## Accounts and persistence (about 2 days)

- [ ] Sign-in with email or a provider so a pilot can move between devices
- [ ] Move pilots and ships from the JSON file to Postgres
- [ ] Spawn pilots where they last left off

## Avatars and walking (about 1 week)

- [ ] Character creator with body, head, outfit and colours, starting from the pilot classes
- [ ] Walk around stations and inside your own ship; climb into the cockpit to fly
- [ ] See other pilots' avatars, with emotes and nearby chat

## A better hangar (about 3 days)

- [ ] Part rotation and more shapes (wedges, slopes, large hulls)
- [ ] Mirror building, undo and redo
- [ ] Share a ship by link; browse and rate other pilots' ships

## Worlds you can land on (about 1 week)

- [ ] Planet terrain with level of detail as you descend
- [ ] Atmospheric flight, where wings start to matter
- [ ] Landing pads and surface outposts

## A living universe (about 2 weeks)

- [ ] Mining, cargo and trading between stations, with prices that follow supply
- [ ] Contracts from the factions in the lore, with reputation per faction
- [ ] Computer-controlled traffic and events that affect a whole universe

## Scale (about 1 week)

- [ ] Binary snapshots and interest management so a system can hold hundreds of pilots
- [ ] Several realm processes with handoff between them on jumps
- [ ] Shared rate limits (Redis) once there is more than one server
- [ ] Replays and a photo mode built on the deterministic simulation
