'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { Blueprint } from '@/sim/blueprint';
import { getUniverse } from '@/sim/universe';
import { api, tokenStore, type PilotProfile } from '@/lib/api';
import { ensurePilot } from '@/lib/pilot';

// three.js needs the browser, so the game only renders on the client
const Game = dynamic(() => import('@/game/Game'), { ssr: false, loading: () => <Splash text="Loading the flight deck…" /> });

function Splash({ text }: { text: string }) {
  return (
    <main className="splash">
      <div className="splash-card">
        <div className="spinner" />
        <p>{text}</p>
        <Link href="/">Back to the launch bay</Link>
      </div>
    </main>
  );
}

function Play() {
  const params = useSearchParams();
  const shipId = params.get('ship') ?? 'kestrel';
  const requested = params.get('u') ?? 'prime';
  const universe = getUniverse(requested) ? requested : 'prime';
  const system = Math.max(0, Math.min(getUniverse(universe)!.systemCount - 1, Number(params.get('s') ?? 0) || 0));
  const online = params.get('offline') !== '1';
  const [blueprint, setBlueprint] = useState<Blueprint>();
  const [pilot, setPilot] = useState<PilotProfile>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    Promise.all([api.blueprints.get(shipId), ensurePilot()])
      .then(([ship, me]) => {
        setBlueprint({ name: ship.name, parts: ship.parts });
        setPilot(me);
      })
      .catch(e => setError(e.message));
  }, [shipId]);

  if (error) return <Splash text={error} />;
  if (!blueprint || !pilot) return <Splash text="Fuelling your ship…" />;
  return (
    <Game
      name={pilot.name}
      color={pilot.color}
      pilotClass={pilot.pilotClass}
      token={tokenStore.get()}
      blueprint={blueprint}
      universe={universe}
      system={system}
      online={online}
    />
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<Splash text="Loading…" />}>
      <Play />
    </Suspense>
  );
}
