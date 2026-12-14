'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { Blueprint } from '@/sim/blueprint';
import { getUniverse } from '@/sim/universe';
import { loadPilot } from '@/lib/pilot';

// three.js needs the browser, so the game only renders on the client
const Game = dynamic(() => import('@/game/Game'), { ssr: false, loading: () => <Splash text="Loading…" /> });

function Splash({ text }: { text: string }) {
  return (
    <main style={{ display: 'grid', placeItems: 'center', height: '100vh' }}>
      <div className="panel" style={{ textAlign: 'center' }}>
        <p>{text}</p>
        <Link href="/">Back to the hangar bay</Link>
      </div>
    </main>
  );
}

function Play() {
  const params = useSearchParams();
  const shipId = params.get('ship') ?? 'kestrel';
  const universe = getUniverse(params.get('u') ?? 'prime') ? params.get('u') ?? 'prime' : 'prime';
  const system = Math.max(0, Math.min(getUniverse(universe)!.systemCount - 1, Number(params.get('s') ?? 0) || 0));
  const online = params.get('offline') !== '1';
  const [blueprint, setBlueprint] = useState<Blueprint>();
  const [error, setError] = useState<string>();
  const [pilot, setPilot] = useState<{ name: string; color: string }>();

  useEffect(() => {
    setPilot(loadPilot());
    fetch(`/api/blueprints/${encodeURIComponent(shipId)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('That ship could not be found'))))
      .then(b => setBlueprint({ name: b.name, parts: b.parts }))
      .catch(e => setError(e.message));
  }, [shipId]);

  if (error) return <Splash text={error} />;
  if (!blueprint || !pilot) return <Splash text="Preparing your ship…" />;
  return <Game name={pilot.name} color={pilot.color} blueprint={blueprint} universe={universe} system={system} online={online} />;
}

export default function PlayPage() {
  return (
    <Suspense fallback={<Splash text="Loading…" />}>
      <Play />
    </Suspense>
  );
}
