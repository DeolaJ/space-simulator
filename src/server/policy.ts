import type { PilotRecord } from './pilots';
import type { StoredBlueprint } from './blueprints';

// Who may do what. Every write goes through `can`, so the rules live in one place.
//
//   pilot   builds ships, edits and deletes their own, edits their own profile
//   admin   everything a pilot can, and may delete anyone's ship (moderation)
//
// Admins are listed by pilot id in ADMIN_PILOT_IDS.

export type Role = 'pilot' | 'admin';

export const roleOf = (pilot: PilotRecord): Role =>
  (process.env.ADMIN_PILOT_IDS ?? '').split(',').map(s => s.trim()).includes(pilot.id) ? 'admin' : 'pilot';

export type Decision = { ok: true } | { ok: false; status: 403 | 404; reason: string };

const allow: Decision = { ok: true };
const deny = (reason: string): Decision => ({ ok: false, status: 403, reason });

export const can = (
  pilot: PilotRecord,
  action: 'blueprint:create' | 'blueprint:update' | 'blueprint:delete' | 'pilot:update',
  resource?: StoredBlueprint | PilotRecord,
): Decision => {
  const admin = roleOf(pilot) === 'admin';
  switch (action) {
    case 'blueprint:create':
      return allow;
    case 'blueprint:update':
    case 'blueprint:delete': {
      const ship = resource as StoredBlueprint | undefined;
      if (!ship) return { ok: false, status: 404, reason: 'Unknown blueprint' };
      if (ship.starter) return deny('Starter ships cannot be changed');
      if (ship.pilotId === pilot.id) return allow;
      if (action === 'blueprint:delete' && admin) return allow;
      return deny('Only the pilot who built this ship can change it');
    }
    case 'pilot:update':
      return (resource as PilotRecord | undefined)?.id === pilot.id ? allow : deny('You can only change your own profile');
  }
};
