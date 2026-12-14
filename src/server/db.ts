import { promises as fs } from 'node:fs';
import path from 'node:path';

// A tiny JSON-file store. Each collection loads once into memory and writes are
// queued so they never overlap. Next.js route handlers and the realm run in the
// same process but load separate copies of this module, so the in-memory data
// lives on globalThis where both can see it.

const DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');

interface Store<T> {
  items: Map<string, T>;
  loaded?: Promise<void>;
  writing: Promise<void>;
}

const stores = ((globalThis as { __stores?: Map<string, Store<unknown>> }).__stores ??= new Map());

export const collection = <T extends { id: string }>(name: string) => {
  const file = path.join(DIR, `${name}.json`);
  if (!stores.has(name)) stores.set(name, { items: new Map(), writing: Promise.resolve() });
  const store = stores.get(name) as Store<T>;

  const load = () => (store.loaded ??= fs.readFile(file, 'utf8')
    .then(text => { for (const item of JSON.parse(text) as T[]) store.items.set(item.id, item); })
    .catch(() => {}));

  const flush = () => {
    store.writing = store.writing.then(async () => {
      await fs.mkdir(DIR, { recursive: true });
      const tmp = `${file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify([...store.items.values()], null, 2));
      await fs.rename(tmp, file);
    });
    return store.writing;
  };

  return {
    async all() { await load(); return [...store.items.values()]; },
    async get(id: string) { await load(); return store.items.get(id); },
    async put(item: T) { await load(); store.items.set(item.id, item); await flush(); return item; },
    async remove(id: string) { await load(); const had = store.items.delete(id); if (had) await flush(); return had; },
  };
};
