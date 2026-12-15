'use client';

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { Blueprint } from '@/sim/blueprint';
import { Controls } from './controls';
import { GameSession } from './session';
import { Scene } from './Scene';
import { Hud, JumpMap } from './Hud';
import { pushMessage, useHud } from './store';

export interface GameProps {
  name: string;
  color: string;
  blueprint: Blueprint;
  pilotClass: string;
  token: string | null;
  universe: string;
  system: number;
  online: boolean;
}

export default function Game(props: GameProps) {
  const [version, bump] = useReducer((n: number) => n + 1, 0);
  const [target, setTarget] = useState(0);
  const showMap = useHud(s => s.showMap);
  const labels = useRef<HTMLDivElement>(null);

  const session = useMemo(
    () => new GameSession(props.name, props.color, props.blueprint, props.pilotClass, props.token, props.universe, props.system, props.online),
    [props.name, props.color, props.blueprint, props.pilotClass, props.token, props.universe, props.system, props.online],
  );

  const controls = useMemo(() => new Controls(action => {
    if (action === 't') setTarget(t => t + 1);
    if (action === 'h') useHud.setState(s => ({ showHelp: !s.showHelp }));
    if (action === 'j') useHud.setState(s => ({ showMap: !s.showMap }));
    if (action === 'Escape') useHud.setState({ showMap: false });
    if (action === 'b') {
      session.respawn();
      pushMessage('Back at the station');
    }
  }), [session]);

  useEffect(() => {
    session.onChange = bump;
    session.onMessage = pushMessage;
    session.start();
    return () => session.dispose();
  }, [session]);

  useEffect(() => {
    controls.attach();
    return () => controls.dispose();
  }, [controls]);

  const jump = (universe: string, system: number) => {
    useHud.setState({ showMap: false });
    if (!session.stats.canCruise) {
      pushMessage('This ship needs a cruise drive to jump');
      return;
    }
    controls.throttle = 0;
    controls.cruise = false;
    useHud.setState({ jumping: true });
    setTimeout(() => {
      session.jump(universe, system);
      setTarget(0);
      setTimeout(() => useHud.setState({ jumping: false }), 500);
    }, 900);
  };

  const systemKey = `${session.universe}:${session.system}`;

  return (
    <div className="game">
      <Canvas
        camera={{ fov: 62, near: 0.5, far: 1e13 }}
        gl={{ logarithmicDepthBuffer: true, antialias: true }}
        dpr={[1, 2]}
      >
        <color attach="background" args={['#020308']} />
        <Scene key={systemKey} session={session} controls={controls} targetIndex={target} othersVersion={version} labels={labels} />
      </Canvas>
      <div className="labels" ref={labels}>
        {session.env.system.planets.map((p, i) => (
          <div key={`${systemKey}:${p.id}`} data-key={`planet:${p.id}`} className={`label ${target % (session.env.system.planets.length + 1) === i ? 'target' : ''}`}>{p.name}</div>
        ))}
        <div data-key="station" className={`label ${target % (session.env.system.planets.length + 1) === session.env.system.planets.length ? 'target' : ''}`}>{session.env.system.station.name}</div>
        {[...session.others.values()].map(o => (
          <div key={o.info.id} data-key={o.info.id} className="label pilot" style={{ color: o.info.color }}>{o.info.name}</div>
        ))}
      </div>
      <Hud pilotName={props.name} pilotClass={props.pilotClass} />
      {showMap && (
        <JumpMap
          current={{ universe: session.universe, system: session.system }}
          onJump={jump}
          onClose={() => useHud.setState({ showMap: false })}
        />
      )}
    </div>
  );
}
