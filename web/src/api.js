import { createSeed } from '../../shared/seed.js';
import { apply, migrate } from '../../shared/index.js';

const KEY = 'sites-finance-demo-v1';

const server = {
  async call(path, user, body) {
    const res = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-user': user || '' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({ error: 'السيرفر مش بيرد' }));
    if (!res.ok) throw Object.assign(new Error(data.error), { fields: data.fields });
    return data;
  },
  load() { return this.call('state'); },
  run(name, payload, user) { return this.call('actions/' + name, user, payload); },
  reset() { return this.call('reset', '', {}); },
};

// Shared-link build: the same rules run in the browser and data stays on that device.
let local;
const keep = (s) => { local = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: keep in memory */ } return s; };
const browser = {
  async load() { try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved) local = migrate(saved); } catch { /* unreadable: start fresh */ } return local || keep(createSeed()); },
  async run(name, payload, user) { return keep(apply(local, name, payload, user)); },
  async reset() { return keep(createSeed()); },
};

export const isLink = import.meta.env.MODE === 'link';
export default isLink ? browser : server;
