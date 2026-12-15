'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { getPilotClass } from '@/sim/pilots';
import { UNIVERSES } from '@/sim/universe';
import { listSystems } from '@/world/generate';
import { CONTROLS } from './controls';
import { formatDistance, formatSpeed, useHud } from './store';

export function Hud({ pilotName, pilotClass }: { pilotName: string; pilotClass: string }) {
  const h = useHud();
  const pilot = getPilotClass(pilotClass);
  const mode = h.cruising ? 'CRUISE' : h.cruiseRequested ? 'CRUISE ARMED' : 'FLIGHT';
  const dir = h.targetDir;

  return (
    <div className="hud">
      <div className="hud-top panel">
        <div>
          <div className="muted small">{h.universeName} universe</div>
          <div className="big">{h.systemName}</div>
        </div>
        <div className="mono small">
          <span className={h.status === 'online' ? 'good' : h.status === 'offline' ? 'warn' : 'muted'}>● {h.status}</span>
          {h.status === 'online' && <span className="muted"> · {h.players} in system</span>}
          <span className="muted"> · {h.fps.toFixed(0)} fps</span>
          <div className="small" style={{ marginTop: 4 }}>
            <span style={{ color: pilot.color }}>{pilotName}</span>
            <span className="muted"> · {pilot.title}</span>
          </div>
        </div>
      </div>

      <div className="hud-left panel mono">
        <div className="muted small">SPEED</div>
        <div className="big">{formatSpeed(h.speed)}</div>
        <div className="row"><span className="muted">Mode</span><span className={h.cruising ? 'accent' : ''}>{mode}</span></div>
        <div className="row"><span className="muted">Assist</span><span className={h.assist ? 'good' : 'warn'}>{h.assist ? 'ON' : 'OFF'}</span></div>
        <div className="row"><span className="muted">Power</span><span className={h.power < 1 ? 'warn' : ''}>{Math.round(h.power * 100)}%</span></div>
        <div className="throttle">
          <div className="throttle-fill" style={{
            left: h.throttle >= 0 ? '50%' : `${50 + h.throttle * 50}%`,
            width: `${Math.abs(h.throttle) * 50}%`,
          }} />
        </div>
        <div className="row small"><span className="muted">Reverse</span><span className="muted">Throttle</span><span className="muted">Forward</span></div>
      </div>

      <div className="hud-right panel mono">
        <div className="muted small">NEAREST</div>
        <div>{h.nearestName}</div>
        <div className="row"><span className="muted">Altitude</span><span>{formatDistance(h.altitude)}</span></div>
        <div className="muted small" style={{ marginTop: 10 }}>TARGET (T)</div>
        <div className="accent">{h.targetName}</div>
        <div className="row"><span className="muted">Distance</span><span>{formatDistance(h.targetDistance)}</span></div>
        <div className="compass">
          <div className={`compass-dot ${dir.behind ? 'behind' : ''}`} style={{
            left: `${50 + dir.x * (dir.behind ? 46 : Math.min(46, 46))}%`,
            top: `${50 - dir.y * 46}%`,
          }} />
          <div className="compass-cross" />
        </div>
        <div className="muted small">Put the dot in the centre to face the target. A hollow dot means it is behind you.</div>
      </div>

      <div className="hud-messages">
        {h.messages.map(m => <div key={m.id} className="panel message">{m.text}</div>)}
      </div>

      {h.showHelp && (
        <div className="hud-help panel">
          <div className="row"><strong>Controls</strong><span className="muted small">H to hide</span></div>
          {CONTROLS.map(([k, label]) => (
            <div className="row small" key={k}><span className="mono accent">{k}</span><span>{label}</span></div>
          ))}
          <div className="small muted" style={{ marginTop: 8 }}>
            To travel: press T to pick a planet, turn until the dot is centred, climb above 40 km, press C and throttle up.
          </div>
        </div>
      )}

      {h.jumping && <div className="jump-flash"><div>JUMPING</div></div>}

      <Link href="/" className="hud-exit">Leave</Link>
    </div>
  );
}

export function JumpMap({ current, onJump, onClose }: {
  current: { universe: string; system: number };
  onJump: (universe: string, system: number) => void;
  onClose: () => void;
}) {
  const [universe, setUniverse] = useState(current.universe);
  const systems = useMemo(() => listSystems(universe), [universe]);
  const here = systems.find(s => s.index === current.system && universe === current.universe);

  // Lay the galaxy out top-down
  const extent = 33_000;

  return (
    <div className="jump-map" onClick={onClose}>
      <div className="panel jump-panel" onClick={e => e.stopPropagation()}>
        <div className="row">
          <strong>Jump map</strong>
          <button onClick={onClose}>Close (J)</button>
        </div>
        <div className="tabs">
          {UNIVERSES.map(u => (
            <button key={u.id} className={u.id === universe ? 'primary' : ''} onClick={() => setUniverse(u.id)}>{u.name}</button>
          ))}
        </div>
        <p className="muted small">{UNIVERSES.find(u => u.id === universe)?.tagline}</p>
        <div className="galaxy">
          {systems.map(s => {
            const isHere = s === here;
            return (
              <button
                key={s.index}
                className={`star-dot ${isHere ? 'here' : ''}`}
                style={{ left: `${50 + (s.position.x / extent) * 48}%`, top: `${50 + (s.position.z / extent) * 48}%` }}
                title={s.name}
                disabled={isHere}
                onClick={() => onJump(universe, s.index)}
              >
                <span>{s.name}</span>
              </button>
            );
          })}
        </div>
        <p className="muted small">Pick any system to jump there. Crossing into another universe changes the physics your ship flies under.</p>
      </div>
    </div>
  );
}
