'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ShipStats, BlueprintCheck, Blueprint } from '@/sim/blueprint';
import type { Universe } from '@/sim/universe';
import type { SystemSummary } from '@/world/generate';
import type { RealmStatus } from '@/server/realm-status';
import { PRODUCT_NAME } from '@/lib/brand';
import { loadPilot, savePilot, PILOT_COLORS, type Pilot } from '@/lib/pilot';

type ShipEntry = Blueprint & {
  id: string; description?: string; author?: string; starter?: boolean; stats: ShipStats; check: BlueprintCheck;
};

export default function Home() {
  const router = useRouter();
  const [pilot, setPilot] = useState<Pilot>({ name: '', color: PILOT_COLORS[0] });
  const [ships, setShips] = useState<ShipEntry[]>([]);
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [systems, setSystems] = useState<SystemSummary[]>([]);
  const [realm, setRealm] = useState<RealmStatus>({ players: 0, rooms: [] });
  const [ship, setShip] = useState('kestrel');
  const [universe, setUniverse] = useState('prime');
  const [system, setSystem] = useState(0);

  useEffect(() => {
    setPilot(loadPilot());
    fetch('/api/blueprints').then(r => r.json()).then(setShips);
    fetch('/api/universes').then(r => r.json()).then(setUniverses);
    const poll = () => fetch('/api/realm').then(r => r.json()).then(setRealm).catch(() => {});
    poll();
    const timer = setInterval(poll, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch(`/api/universes/${universe}/systems`).then(r => r.json()).then(setSystems);
  }, [universe]);

  const updatePilot = (next: Pilot) => {
    setPilot(next);
    if (next.name.trim()) savePilot({ ...next, name: next.name.trim() });
  };

  const launch = (u = universe, s = system) => {
    savePilot({ name: pilot.name.trim() || 'Pilot', color: pilot.color });
    router.push(`/play?ship=${ship}&u=${u}&s=${s}`);
  };

  return (
    <main className="home">
      <header className="home-header">
        <div>
          <h1>{PRODUCT_NAME}</h1>
          <p className="muted">Build a ship, fly it between planets, and jump to universes where physics works differently. Other pilots fly in the same systems in real time.</p>
        </div>
        <div className="row">
          <span className="muted mono small">{realm.players} pilot{realm.players === 1 ? '' : 's'} online</span>
          <Link href="/hangar"><button>Open the hangar</button></Link>
        </div>
      </header>

      <section className="panel">
        <h2>Pilot</h2>
        <div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
          <input
            aria-label="Callsign"
            placeholder="Callsign"
            maxLength={24}
            value={pilot.name}
            onChange={e => updatePilot({ ...pilot, name: e.target.value })}
          />
          {PILOT_COLORS.map(c => (
            <button
              key={c}
              aria-label={`Colour ${c}`}
              className={`swatch ${pilot.color === c ? 'selected' : ''}`}
              style={{ background: c }}
              onClick={() => updatePilot({ ...pilot, color: c })}
            />
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="row">
          <h2>Ship</h2>
          <Link href={`/hangar?from=${ship}`} className="small">Modify this ship in the hangar</Link>
        </div>
        <div className="cards">
          {ships.map(s => (
            <button key={s.id} className={`card ${ship === s.id ? 'selected' : ''}`} onClick={() => setShip(s.id)}>
              <div className="row"><strong>{s.name}</strong><span className="muted small">{s.starter ? 'Starter' : `by ${s.author ?? 'a pilot'}`}</span></div>
              {s.description && <p className="muted small">{s.description}</p>}
              <div className="mono small stat-grid">
                <span>Mass</span><span>{(s.stats.mass / 1000).toFixed(1)} t</span>
                <span>Acceleration</span><span>{s.stats.acceleration.toFixed(1)} m/s²</span>
                <span>Parts</span><span>{s.parts.length}</span>
                <span>Cruise</span><span className={s.stats.canCruise ? 'good' : 'warn'}>{s.stats.canCruise ? 'Yes' : 'No'}</span>
              </div>
              {s.check.warnings.map(w => <p key={w} className="warn small">{w}</p>)}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Destination</h2>
        <div className="cards">
          {universes.map(u => (
            <button key={u.id} className={`card ${universe === u.id ? 'selected' : ''}`} onClick={() => { setUniverse(u.id); setSystem(0); }}>
              <strong>{u.name}</strong>
              <p className="muted small">{u.tagline}</p>
              <div className="mono small stat-grid">
                <span>Gravity</span><span>×{u.rules.gravityScale}</span>
                <span>Top speed</span><span>{u.rules.flightMaxSpeed} m/s</span>
                <span>Light speed</span><span>{(u.rules.lightSpeed / 1000).toLocaleString()} km/s</span>
                <span>Drag</span><span>{u.rules.linearDrag || 'None'}</span>
              </div>
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <label className="row" style={{ justifyContent: 'flex-start' }}>
            <span className="muted">System</span>
            <select value={system} onChange={e => setSystem(Number(e.target.value))}>
              {systems.map(s => <option key={s.index} value={s.index}>{s.name}</option>)}
            </select>
          </label>
          <button className="primary launch" onClick={() => launch()}>Launch</button>
        </div>
      </section>

      {realm.rooms.length > 0 && (
        <section className="panel">
          <h2>Pilots flying now</h2>
          {realm.rooms.map(r => (
            <div key={`${r.universe}:${r.system}`} className="row room">
              <span>
                <strong>{universes.find(u => u.id === r.universe)?.name ?? r.universe}</strong>
                <span className="muted"> · system {r.system} · {r.players.join(', ')}</span>
              </span>
              <button onClick={() => launch(r.universe, r.system)}>Join them</button>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
