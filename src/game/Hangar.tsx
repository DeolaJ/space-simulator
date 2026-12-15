'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  STARTER_BLUEPRINTS, GRID_LIMIT, checkBlueprint, computeStats, type Blueprint, type PlacedPart,
} from '@/sim/blueprint';
import { CELL_SIZE, PARTS, PART_BY_ID } from '@/sim/parts';
import { api, type PilotProfile } from '@/lib/api';
import { ensurePilot } from '@/lib/pilot';
import { ShipModel } from './ShipModel';

// Click a face of the ship to add the selected part there. Right-click a part to remove it.

type Cell = { x: number; y: number; z: number };
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;
const inBounds = (c: Cell) => [c.x, c.y, c.z].every(v => Math.abs(v) <= GRID_LIMIT);

export default function Hangar() {
  const params = useSearchParams();
  const [blueprint, setBlueprint] = useState<Blueprint>(() => ({ ...STARTER_BLUEPRINTS[0], name: 'My ship' }));
  const [selected, setSelected] = useState('hull');
  const [hover, setHover] = useState<Cell | null>(null);
  const [color, setColor] = useState('#5fd4ff');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string } | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [pilot, setPilot] = useState<PilotProfile>();
  const [editing, setEditing] = useState<string | null>(null); // id of the pilot's own ship being edited

  useEffect(() => {
    ensurePilot().then(p => {
      setPilot(p);
      setColor(p.color);
      const from = params.get('from');
      if (!from) return;
      api.blueprints.get(from).then(b => {
        const own = b.pilotId === p.id;
        setEditing(own ? b.id : null);
        setBlueprint({ name: own ? b.name : `${b.name} Mk II`, parts: b.parts });
      }).catch(() => {});
    }).catch(e => setServerErrors([e.message]));
  }, [params]);

  const stats = useMemo(() => computeStats(blueprint), [blueprint]);
  const check = useMemo(() => checkBlueprint(blueprint), [blueprint]);

  const change = (parts: PlacedPart[]) => {
    setBlueprint(b => ({ ...b, parts }));
    setSaved(null);
    setServerErrors([]);
  };

  const place = (cell: Cell) => {
    if (!inBounds(cell) || blueprint.parts.some(p => same(p, cell))) return;
    change([...blueprint.parts, { part: selected, ...cell }]);
  };

  const remove = (cell: Cell) => {
    if (blueprint.parts.length <= 1) return;
    change(blueprint.parts.filter(p => !same(p, cell)));
  };

  const faceCell = (e: ThreeEvent<PointerEvent | MouseEvent>, cell: Cell): Cell | null => {
    const n = e.face?.normal;
    if (!n) return null;
    return { x: cell.x + Math.round(n.x), y: cell.y + Math.round(n.y), z: cell.z + Math.round(n.z) };
  };

  const save = async (asNew: boolean) => {
    setSaving(true);
    setServerErrors([]);
    try {
      const body = { name: blueprint.name, parts: blueprint.parts };
      const result = editing && !asNew ? await api.blueprints.update(editing, body) : await api.blueprints.create(body);
      setEditing(result.id);
      setSaved({ id: result.id });
    } catch (e) {
      setServerErrors((e as { errors?: string[] }).errors ?? [(e as Error).message]);
    } finally {
      setSaving(false);
    }
  };

  const torqueRatio = Math.max(
    Math.abs(stats.engineTorque.x) / stats.torqueCapacity.x,
    Math.abs(stats.engineTorque.y) / stats.torqueCapacity.y,
  );
  const com = stats.centerOfMass;

  return (
    <div className="hangar">
      <aside className="panel hangar-parts">
        <Link href="/" className="back">← Launch bay</Link>
        <h2>Parts</h2>
        {PARTS.map(p => (
          <button key={p.id} className={`part ${selected === p.id ? 'selected' : ''}`} onClick={() => setSelected(p.id)}>
            <span className="swatch-dot" style={{ background: p.color }} />
            <span>
              <strong>{p.name}</strong>
              <span className="muted small block">{p.description}</span>
            </span>
          </button>
        ))}
        <p className="muted small">Click a face to attach the selected part. Right-click a part to remove it. Drag to look around.</p>
      </aside>

      <div className="hangar-view" onContextMenu={e => e.preventDefault()}>
        <Canvas camera={{ position: [18, 14, 22], fov: 45 }}>
          <color attach="background" args={['#0a0f1a']} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[10, 20, 10]} intensity={2.2} />
          <directionalLight position={[-12, -6, -8]} intensity={0.6} color="#88aaff" />
          <gridHelper args={[(GRID_LIMIT * 2 + 1) * CELL_SIZE, GRID_LIMIT * 2 + 1, '#2a3550', '#18203a']} position={[0, -CELL_SIZE * 1.5, 0]} />

          <ShipModel blueprint={blueprint} color={color} centered={false} throttle={() => 0.6} />

          {blueprint.parts.map(p => (
            <mesh
              key={`${p.x},${p.y},${p.z}`}
              position={[p.x * CELL_SIZE, p.y * CELL_SIZE, p.z * CELL_SIZE]}
              onClick={e => { e.stopPropagation(); if (e.delta < 4) { const c = faceCell(e, p); if (c) place(c); } }}
              onContextMenu={e => { e.stopPropagation(); remove(p); }}
              onPointerMove={e => { e.stopPropagation(); setHover(faceCell(e, p)); }}
              onPointerOut={() => setHover(null)}
            >
              <boxGeometry args={[CELL_SIZE, CELL_SIZE, CELL_SIZE]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          ))}

          {hover && inBounds(hover) && !blueprint.parts.some(p => same(p, hover)) && (
            <mesh position={[hover.x * CELL_SIZE, hover.y * CELL_SIZE, hover.z * CELL_SIZE]}>
              <boxGeometry args={[CELL_SIZE * 0.98, CELL_SIZE * 0.98, CELL_SIZE * 0.98]} />
              <meshBasicMaterial color={PART_BY_ID[selected].color} transparent opacity={0.35} />
            </mesh>
          )}

          {/* Centre of mass */}
          <mesh position={[com.x, com.y, com.z]} renderOrder={10}>
            <sphereGeometry args={[0.35, 16, 12]} />
            <meshBasicMaterial color="#ffffff" depthTest={false} />
          </mesh>

          <OrbitControls enablePan={false} minDistance={8} maxDistance={80} />
        </Canvas>
        <div className="hangar-hint muted small">Forward is towards −Z (away from the engines). The white dot is the centre of mass.</div>
      </div>

      <aside className="panel hangar-stats">
        <input aria-label="Ship name" value={blueprint.name} maxLength={40} onChange={e => setBlueprint(b => ({ ...b, name: e.target.value }))} />
        <div className="mono small stat-grid" style={{ marginTop: 12 }}>
          <span>Parts</span><span>{blueprint.parts.length}</span>
          <span>Mass</span><span>{(stats.mass / 1000).toFixed(1)} t</span>
          <span>Main thrust</span><span>{(stats.mainThrust / 1000).toFixed(0)} kN</span>
          <span>Acceleration</span><span>{stats.acceleration.toFixed(1)} m/s²</span>
          <span>RCS thrust</span><span>{(stats.rcsThrust / 1000).toFixed(0)} kN</span>
          <span>Power</span><span className={stats.powerRatio < 1 ? 'warn' : ''}>{stats.powerGenerated} / {stats.powerDrawn} kW</span>
          <span>Thrust balance</span><span className={torqueRatio > 1 ? 'bad' : torqueRatio > 0.5 ? 'warn' : 'good'}>{torqueRatio < 0.05 ? 'Straight' : `${Math.round(torqueRatio * 100)}% of turn force`}</span>
          <span>Cruise and jump</span><span className={stats.canCruise ? 'good' : 'warn'}>{stats.canCruise ? 'Yes' : 'No'}</span>
          <span>Cargo</span><span>{stats.cargo} units</span>
        </div>

        {check.errors.map(e => <p key={e} className="bad small">{e}</p>)}
        {check.warnings.map(w => <p key={w} className="warn small">{w}</p>)}
        {serverErrors.map(e => <p key={e} className="bad small">{e}</p>)}

        <div className="row" style={{ marginTop: 12 }}>
          <select aria-label="Start from" value="" onChange={e => {
            const starter = STARTER_BLUEPRINTS.find(s => s.id === e.target.value);
            if (starter) change(starter.parts);
          }}>
            <option value="">Start from…</option>
            {STARTER_BLUEPRINTS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          {editing && <button className="btn" disabled={saving || check.errors.length > 0} onClick={() => save(true)}>Save as new</button>}
          <button className="btn primary" disabled={saving || check.errors.length > 0 || !pilot} onClick={() => save(false)}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Save ship'}
          </button>
        </div>
        {saved && (
          <p className="good small">
            Saved. <Link href={`/play?ship=${saved.id}`}>Fly it now</Link> or pick it on the <Link href="/">launch page</Link>.
          </p>
        )}
      </aside>
    </div>
  );
}
