'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Universe } from '@/sim/universe';
import type { SystemSummary } from '@/world/generate';
import type { RealmStatus } from '@/server/realm-status';
import { PILOT_CLASSES, getPilotClass } from '@/sim/pilots';
import { PRODUCT_NAME } from '@/lib/brand';
import { api, type PilotProfile, type ShipEntry } from '@/lib/api';
import { ensurePilot, PILOT_COLORS } from '@/lib/pilot';
import { Emblem, Logo, StatBar } from '@/components/ui';

const REALM_LORE: Record<string, string> = {
  prime: 'The realm that kept the old rules. Most ships are built here and most pilots learn to fly here.',
  gravewell: 'Everything is heavier. The richest ore in the three realms, and stars that swallow careless pilots.',
  driftreach: 'Space is thick with the Veil. Ships coast to a stop, cruise is very fast, and the charts change every season.',
};

const formatDistance = (m: number) =>
  m < 1e6 ? `${(m / 1000).toFixed(0)} km` : m < 1e9 ? `${(m / 1e6).toFixed(1)}k km` : `${(m / 1.496e11).toFixed(2)} AU`;

export default function Home() {
  const router = useRouter();
  const [pilot, setPilot] = useState<PilotProfile>();
  const [ships, setShips] = useState<ShipEntry[]>([]);
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [systems, setSystems] = useState<SystemSummary[]>([]);
  const [realm, setRealm] = useState<RealmStatus>({ players: 0, rooms: [] });
  const [ship, setShip] = useState('kestrel');
  const [universe, setUniverse] = useState('prime');
  const [system, setSystem] = useState(0);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    ensurePilot().then(p => { setPilot(p); setName(p.name); }).catch(e => setError(e.message));
    api.blueprints.list().then(setShips).catch(e => setError(e.message));
    api.universes.list().then(setUniverses).catch(() => {});
    const poll = () => api.realm.status().then(setRealm).catch(() => {});
    poll();
    const timer = setInterval(poll, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api.universes.systems(universe).then(setSystems).catch(() => {});
  }, [universe]);

  const update = (changes: Partial<Pick<PilotProfile, 'name' | 'color' | 'pilotClass'>>) => {
    if (!pilot) return;
    setPilot({ ...pilot, ...changes });
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      api.pilots.update(changes).then(setPilot).catch(e => setError(e.message));
    }, changes.name !== undefined ? 500 : 0);
  };

  const removeShip = async (id: string) => {
    try {
      await api.blueprints.remove(id);
      setShips(list => list.filter(s => s.id !== id));
      if (ship === id) setShip('kestrel');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const launch = (u = universe, s = system) => router.push(`/play?ship=${ship}&u=${u}&s=${s}`);

  // Stat bars compare ships against the best in the list
  const scale = useMemo(() => {
    const turn = (s: ShipEntry) => s.stats.torqueCapacity.y / s.stats.inertia.y;
    return {
      accel: Math.max(1, ...ships.map(s => s.stats.acceleration)),
      turn: Math.max(0.001, ...ships.map(turn)),
      cargo: Math.max(1, ...ships.map(s => s.stats.cargo)),
      mass: Math.max(1, ...ships.map(s => s.stats.mass)),
      turnOf: turn,
    };
  }, [ships]);

  const currentClass = getPilotClass(pilot?.pilotClass);
  const currentShip = ships.find(s => s.id === ship);
  const currentUniverse = universes.find(u => u.id === universe);
  const currentSystem = systems.find(s => s.index === system);
  const resume = pilot?.location;
  const resumeName = resume && universes.find(u => u.id === resume.universe)?.name;

  return (
    <div className="page">
      <nav className="nav">
        <Link href="/" className="brand"><Logo /> {PRODUCT_NAME}</Link>
        <div className="nav-right">
          <span className="pill"><span className="dot live" /> {realm.players} online</span>
          <Link href="/hangar" className="btn ghost">Hangar</Link>
          {pilot && (
            <span className="pill pilot-pill">
              <span className="dot" style={{ background: pilot.color }} />
              {pilot.name} · {currentClass.title}
            </span>
          )}
        </div>
      </nav>

      <header className="hero">
        <p className="eyebrow">Three realms · One sky</p>
        <h1>Fly the Sundered realms.</h1>
        <p className="lead">
          Pick a pilot, take a ship or build your own, and cross between universes where gravity, drag and the speed of light all change. Everyone flying the same system sees each other live.
        </p>
        <div className="hero-actions">
          <button className="btn primary lg" onClick={() => launch()}>Launch now</button>
          {resume && resumeName && (
            <button className="btn lg" onClick={() => { setUniverse(resume.universe); setSystem(resume.system); launch(resume.universe, resume.system); }}>
              Continue in {resumeName}
            </button>
          )}
          <Link href="/hangar" className="btn ghost lg">Build a ship</Link>
        </div>
        {pilot && (
          <div className="hero-stats">
            <div><span className="num">{formatDistance(pilot.stats.distance)}</span><span className="label-sm">flown</span></div>
            <div><span className="num">{pilot.stats.jumps}</span><span className="label-sm">jumps</span></div>
            <div><span className="num">{pilot.stats.systemsVisited.length}</span><span className="label-sm">systems visited</span></div>
            <div><span className="num">{Math.round(pilot.stats.flightTime / 60)}m</span><span className="label-sm">in the cockpit</span></div>
          </div>
        )}
        {error && <p className="error-banner">{error}</p>}
      </header>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Step 1</p>
            <h2>Choose your pilot</h2>
          </div>
          {pilot && (
            <div className="identity">
              <input aria-label="Callsign" value={name} maxLength={24} onChange={e => { setName(e.target.value); if (e.target.value.trim()) update({ name: e.target.value.trim() }); }} />
              <div className="swatches">
                {PILOT_COLORS.map(c => (
                  <button key={c} aria-label={`Colour ${c}`} className={`swatch ${pilot.color === c ? 'selected' : ''}`} style={{ background: c }} onClick={() => update({ color: c })} />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="grid pilots">
          {PILOT_CLASSES.map(p => (
            <button key={p.id} className={`card pilot-card ${pilot?.pilotClass === p.id ? 'selected' : ''}`} style={{ '--tint': p.color } as React.CSSProperties} onClick={() => update({ pilotClass: p.id })}>
              <div className="card-top">
                <Emblem name={p.name} color={p.color} />
                <div>
                  <div className="card-title">{p.name}</div>
                  <div className="card-sub">{p.title} · {p.faction}</div>
                </div>
              </div>
              <p className="card-body">{p.bio}</p>
              <ul className="traits">
                {p.pros.map(t => <li key={t} className="pro">{t}</li>)}
                {p.cons.map(t => <li key={t} className="con">{t}</li>)}
              </ul>
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Step 2</p>
            <h2>Choose your ship</h2>
          </div>
          <Link href={`/hangar?from=${ship}`} className="btn ghost">Modify in the hangar</Link>
        </div>
        <div className="grid ships">
          {ships.map(s => {
            const mine = pilot && s.pilotId === pilot.id;
            return (
              <div key={s.id} role="button" tabIndex={0} className={`card ship-card ${ship === s.id ? 'selected' : ''}`} onClick={() => setShip(s.id)} onKeyDown={e => e.key === 'Enter' && setShip(s.id)}>
                <div className="row">
                  <div>
                    <div className="card-title">{s.name}</div>
                    <div className="card-sub">{s.starter ? s.role : mine ? 'Your design' : `Built by ${s.author ?? 'a pilot'}`}</div>
                  </div>
                  <span className={`chip ${s.stats.canCruise ? '' : 'chip-warn'}`}>{s.stats.canCruise ? 'Cruise + jump' : 'No cruise'}</span>
                </div>
                {s.description && <p className="card-body">{s.description}</p>}
                <div className="bars">
                  <StatBar label="Acceleration" value={s.stats.acceleration / scale.accel} text={`${s.stats.acceleration.toFixed(0)} m/s²`} />
                  <StatBar label="Turning" value={scale.turnOf(s) / scale.turn} text={`${Math.round((scale.turnOf(s) / scale.turn) * 100)}`} />
                  <StatBar label="Cargo" value={s.stats.cargo / scale.cargo} text={`${s.stats.cargo}`} />
                  <StatBar label="Mass" value={s.stats.mass / scale.mass} text={`${(s.stats.mass / 1000).toFixed(1)} t`} muted />
                </div>
                {(s.pros || s.cons) && (
                  <ul className="traits">
                    {s.pros?.map(t => <li key={t} className="pro">{t}</li>)}
                    {s.cons?.map(t => <li key={t} className="con">{t}</li>)}
                  </ul>
                )}
                {!s.starter && s.check.warnings.length > 0 && (
                  <ul className="traits">{s.check.warnings.map(w => <li key={w} className="con">{w}</li>)}</ul>
                )}
                {mine && (
                  <div className="card-actions">
                    <Link href={`/hangar?from=${s.id}`} className="btn ghost sm" onClick={e => e.stopPropagation()}>Edit</Link>
                    <button className="btn ghost sm danger" onClick={e => { e.stopPropagation(); removeShip(s.id); }}>Delete</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Step 3</p>
            <h2>Choose your realm</h2>
          </div>
        </div>
        <div className="grid realms">
          {universes.map(u => (
            <button key={u.id} className={`card realm-card realm-${u.id} ${universe === u.id ? 'selected' : ''}`} onClick={() => { setUniverse(u.id); setSystem(0); }}>
              <div className="card-title xl">{u.name}</div>
              <p className="card-body">{REALM_LORE[u.id] ?? u.tagline}</p>
              <dl className="specs">
                <div><dt>Gravity</dt><dd>×{u.rules.gravityScale}</dd></div>
                <div><dt>Top speed</dt><dd>{u.rules.flightMaxSpeed} m/s</dd></div>
                <div><dt>Light</dt><dd>{(u.rules.lightSpeed / 1e6).toFixed(0)}k km/s</dd></div>
                <div><dt>Drag</dt><dd>{u.rules.linearDrag || '—'}</dd></div>
              </dl>
            </button>
          ))}
        </div>
      </section>

      {realm.rooms.length > 0 && (
        <section className="section">
          <div className="section-head"><div><p className="eyebrow">Live</p><h2>Pilots flying now</h2></div></div>
          <div className="rooms">
            {realm.rooms.map(r => (
              <div key={`${r.universe}:${r.system}`} className="room">
                <span><strong>{universes.find(u => u.id === r.universe)?.name ?? r.universe}</strong> <span className="muted">system {r.system}</span></span>
                <span className="muted">{r.players.join(', ')}</span>
                <button className="btn sm" onClick={() => launch(r.universe, r.system)}>Join</button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="launch-bar">
        <div className="launch-summary">
          <Emblem name={currentClass.name} color={currentClass.color} small />
          <div>
            <div className="launch-line"><strong>{currentClass.name}</strong> in the <strong>{currentShip?.name ?? '…'}</strong></div>
            <div className="muted small">Bound for {currentUniverse?.name ?? '…'}</div>
          </div>
        </div>
        <div className="launch-controls">
          <select aria-label="System" value={system} onChange={e => setSystem(Number(e.target.value))}>
            {systems.map(s => <option key={s.index} value={s.index}>{s.name}</option>)}
          </select>
          <button className="btn primary" onClick={() => launch()}>Launch to {currentSystem?.name ?? '…'}</button>
        </div>
      </div>

      <footer className="footer muted small">
        Read the <a href="https://github.com/DeolaJ/space-simulator/blob/main/docs/LORE.md">lore</a> · <a href="/api/health">API status</a>
      </footer>
    </div>
  );
}
