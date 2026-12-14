# Plan

## Where it stands

Playable end to end in the browser:

- Three universes with different physics, 120 generated star systems between them
- Planets on Keplerian orbits, a station in every system
- Newtonian flight with assist, boost, cruise and jumps between systems and universes
- A hangar with ten part types; ship stats and handling come from the build
- Multiplayer with server authority, client prediction and smoothing
- REST API for universes, systems, parts, blueprints and live players
- CI for typecheck, tests and build; a Dockerfile for deployment

## Next

Each step ends with something playable.

### 1. Accounts and persistence
- Sign-in (Supabase Auth or similar) so ships and progress follow the pilot
- Move blueprints from the JSON file to Postgres
- Remember where each pilot was when they left

### 2. Avatars and walking
- Character creator with body, head, outfit and colours
- Walk around stations and inside your own ship; climb into the cockpit to fly
- See other pilots' avatars, with emotes and proximity chat

### 3. A better hangar
- Part rotation and more shapes (wedges, slopes, large hulls)
- Mirror building, undo and redo
- Share a ship by link; browse and rate other pilots' ships

### 4. Worlds you can land on
- Planet terrain with level of detail as you descend
- Atmospheric flight, where wings start to matter
- Landing pads and surface outposts

### 5. A living universe
- Mining, cargo and trading between stations, with prices that respond to supply
- Computer-controlled traffic and missions
- Events that affect a whole universe

### 6. Scale
- Binary snapshots and interest management, so a system can hold hundreds of pilots
- Several realm processes with handoff between them on jumps
- Replays and a photo mode, built on the deterministic simulation
