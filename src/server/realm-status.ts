// The realm runs in the custom server process. Route handlers are bundled
// separately by Next.js, so the two share live numbers through globalThis.

export interface RealmStatus {
  players: number;
  rooms: { universe: string; system: number; players: string[] }[];
}

const g = globalThis as { __realmStatus?: () => RealmStatus };

export const publishRealmStatus = (fn: () => RealmStatus) => {
  g.__realmStatus = fn;
};

export const realmStatus = (): RealmStatus => g.__realmStatus?.() ?? { players: 0, rooms: [] };
