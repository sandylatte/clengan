import { DEFAULT_SPLIT, MONTH_PLANS_KEY, CATEGORY_LIMITS_KEY } from './budget.js';
import { LAST_BACKUP_KEY, BACKUP_SNOOZE_KEY } from './backup.js';

// Every setting kept in the database's settings store, in one table: its
// fallback, how an unreadable stored value is repaired on read, and whether
// it describes the ledger (exported, synced) or only this device.
//
// Repair is read-side only and never writes back: a bad value restored from a
// hand-edited backup stays in the store, untouched, until a real edit replaces
// it. It only guarantees every reader gets the right SHAPE.
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const map = (v) => (isObject(v) ? v : {});

// Chat's unsaved drafts. Not records yet, so they stay on this device.
export const CHAT_DRAFTS_KEY = 'chat-drafts';

export const SETTINGS = {
  split: { fallback: DEFAULT_SPLIT, repair: (v) => (isObject(v) ? v : DEFAULT_SPLIT) },
  'default-account': { fallback: '', repair: (v) => (typeof v === 'string' ? v : '') },
  [MONTH_PLANS_KEY]: { fallback: {}, repair: map },
  [CATEGORY_LIMITS_KEY]: { fallback: {}, repair: map },
  [LAST_BACKUP_KEY]: { fallback: null, device: true },
  [BACKUP_SNOOZE_KEY]: { fallback: null, device: true },
  [CHAT_DRAFTS_KEY]: {
    fallback: [], device: true, repair: (v) => (Array.isArray(v) ? v.filter((d) => isObject(d) && d.id && Array.isArray(d.guess)) : []),
  },
};

// Named one by one rather than dumped from the store, so a device preference
// cannot ride along into a file the user shares or restores onto another phone.
export const EXPORT_KEYS = Object.keys(SETTINGS).filter((k) => !SETTINGS[k].device);
// Neither leave nor arrive through sync: when THIS phone last backed up says
// nothing about the other one.
export const DEVICE_KEYS = new Set(Object.keys(SETTINGS).filter((k) => SETTINGS[k].device));

export function repairSetting(key, value) {
  const spec = SETTINGS[key];
  if (!spec) throw new Error(`unknown setting "${key}"`);
  return spec.repair ? spec.repair(value) : value;
}

// The one way to read a setting: `get` is db.getSetting (kept a parameter so
// this file stays pure and testable without IndexedDB).
export async function readSetting(get, key) {
  return repairSetting(key, await get(key, SETTINGS[key].fallback));
}
