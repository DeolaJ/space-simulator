import { describe, expect, it } from 'vitest';
import { STARTER_BLUEPRINTS, checkBlueprint, computeStats, type Blueprint } from './blueprint';
import { IDLE_INPUT, spawnState, stepShip, type Environment } from './flight';
import { UNIVERSES } from './universe';
import { generateSystem } from '@/world/generate';

const env: Environment = { system: generateSystem('prime', 0), rules: UNIVERSES[0].rules };

describe('blueprints', () => {
  it('starter ships are all flyable', () => {
    for (const bp of STARTER_BLUEPRINTS) expect(checkBlueprint(bp).errors).toEqual([]);
  });

  it('rejects ships with missing parts or loose pieces', () => {
    const { errors } = checkBlueprint({ name: 'Bad', parts: [{ part: 'hull', x: 0, y: 0, z: 0 }, { part: 'hull', x: 3, y: 0, z: 0 }] });
    expect(errors).toContain('A ship needs a cockpit');
    expect(errors).toContain('Some parts are not attached to the ship');
  });

  it('an off-centre engine makes the ship turn', () => {
    const mule = STARTER_BLUEPRINTS.find(b => b.id === 'mule')!;
    const kestrel = STARTER_BLUEPRINTS.find(b => b.id === 'kestrel')!;
    expect(Math.abs(computeStats(mule).engineTorque.y)).toBeGreaterThan(0);
    expect(computeStats(kestrel).engineTorque.y).toBeCloseTo(0);
  });
});

describe('pilots', () => {
  const kestrel = STARTER_BLUEPRINTS[0];

  it('change how a ship performs', () => {
    expect(computeStats(kestrel, 'hauler').mainThrust).toBeCloseTo(computeStats(kestrel).mainThrust * 1.25);
    expect(computeStats(kestrel, 'ace').torqueCapacity.y).toBeCloseTo(computeStats(kestrel).torqueCapacity.y * 1.35);
    expect(computeStats(kestrel, 'engineer').powerGenerated).toBeCloseTo(900 * 1.3);
  });

  it('a courier cruises faster than an ace', () => {
    const cruise = (pilot: string) => {
      const stats = computeStats(kestrel, pilot);
      let state = spawnState(env);
      for (let i = 0; i < 600; i++) state = stepShip(state, { ...IDLE_INPUT, thrust: 1, cruise: true }, stats, env, i / 60);
      return state.cruiseSpeed;
    };
    expect(cruise('courier')).toBeGreaterThan(cruise('ace') * 1.3);
  });
});

describe('flight', () => {
  const fly = (blueprint: Blueprint = STARTER_BLUEPRINTS[0], steps = 120, cruise = false) => {
    const stats = computeStats(blueprint);
    let state = spawnState(env);
    for (let i = 0; i < steps; i++) {
      state = stepShip(state, { ...IDLE_INPUT, thrust: 1, cruise }, stats, env, i / 60);
    }
    return state;
  };

  it('is deterministic, so the server and the browser agree', () => {
    expect(fly()).toEqual(fly());
  });

  it('cruise needs a cruise drive', () => {
    const noDrive = { name: 'No drive', parts: STARTER_BLUEPRINTS[0].parts.filter(p => p.part !== 'drive' && p.part !== 'engine').concat([{ part: 'engine', x: 0, y: 0, z: 1 }]) };
    expect(checkBlueprint(noDrive).errors).toEqual([]);
    expect(fly(noDrive, 60, true).cruising).toBe(false);
    expect(fly(STARTER_BLUEPRINTS[0], 60, true).cruising).toBe(true);
  });
});
