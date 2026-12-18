/**
 * Browser-only live draw ledger. A single IDB readwrite transaction serializes
 * each change across tabs. No preview data, UI state, analytics, or network.
 * A draw is persisted BEFORE animation; only confirm(id) consumes the prize.
 */
export type Person = { id: string; name: string; department?: string };
export type Prize = {
  id: string; name: string; capacity?: number; batchSize?: number; bonus?: boolean;
};
export type Draw = {
  id: string; prize: Prize; winners: Person[]; createdAt: string; confirmedAt?: string;
};
export type State = {
  revision: number; people: Person[]; prizes: Prize[]; pending: Draw | null; history: Draw[];
};
export type LedgerCode =
  | "INVALID_PERSON" | "DUPLICATE_ID" | "INVALID_PRIZE" | "DUPLICATE_PRIZE"
  | "NOT_FOUND" | "INVALID_COUNT" | "CAPACITY" | "EXHAUSTED" | "PENDING"
  | "HAS_HISTORY" | "STALE" | "CRYPTO" | "STORAGE" | "CORRUPT";

export class LedgerError extends Error {
  readonly code: LedgerCode;
  constructor(code: LedgerCode) {
    super(code); // Never include roster data in errors/logs.
    this.name = "LedgerError";
    this.code = code;
  }
}

function fail(code: LedgerCode): never { throw new LedgerError(code); }
const key = (id: string) => id.normalize("NFKC").trim().toUpperCase();
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const badText = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
function field(value: unknown, code: LedgerCode, max = 128): string {
  if (typeof value !== "string") fail(code);
  const text = value.trim();
  if (!text || text.length > max || badText.test(text)) fail(code);
  return text;
}
function person(input: Person): Person {
  const id = field(input?.id, "INVALID_PERSON");
  const name = field(input.name, "INVALID_PERSON");
  if (input.department === undefined ||
      (typeof input.department === "string" && !input.department.trim())) return { id, name };
  return { id, name, department: field(input.department, "INVALID_PERSON", 256) };
}
function roster(inputs: Person[]): Person[] {
  if (!Array.isArray(inputs) || !inputs.length) fail("INVALID_PERSON");
  const seen = new Set<string>();
  return Array.from(inputs, p => {
    const value = person(p), k = key(value.id);
    if (seen.has(k)) fail("DUPLICATE_ID");
    seen.add(k);
    return value;
  });
}
function prize(input: Prize): Prize {
  const out: Prize = {
    id: field(input?.id, "INVALID_PRIZE"), name: field(input?.name, "INVALID_PRIZE")
  };
  if (input.capacity !== undefined) {
    if (!positive(input.capacity)) fail("INVALID_PRIZE");
    out.capacity = input.capacity;
  }
  if (input.batchSize !== undefined) {
    if (!positive(input.batchSize) || (out.capacity !== undefined && input.batchSize > out.capacity))
      fail("INVALID_PRIZE");
    out.batchSize = input.batchSize;
  }
  if (input.bonus !== undefined) {
    if (typeof input.bonus !== "boolean") fail("INVALID_PRIZE");
    out.bonus = input.bonus;
  }
  return out;
}

function used(state: State, prizeId: string): number {
  let count = 0;
  for (const r of state.history) if (r.prize.id === prizeId) count += r.winners.length;
  if (state.pending?.prize.id === prizeId) count += state.pending.winners.length;
  return count;
}

export function eligible(state: State): Person[] {
  const ids = new Set<string>();
  for (const r of state.history) for (const p of r.winners) ids.add(key(p.id));
  if (state.pending) for (const p of state.pending.winners) ids.add(key(p.id));
  return state.people.filter(p => !ids.has(key(p.id)));
}

export function remaining(state: State, prizeId: string): number {
  const p = state.prizes.find(x => x.id === prizeId);
  if (!p) return 0;
  return Math.max(0, Math.min(eligible(state).length, (p.capacity ?? Infinity) - used(state, p.id)));
}

// Reject damaged or incompatible records instead of silently replacing winners.
function checked(raw: unknown): State {
  const value = raw as State;
  try {
    if (!value || !Number.isSafeInteger(value.revision) || value.revision < 0 ||
        !Array.isArray(value.people) || !Array.isArray(value.prizes) ||
        !Array.isArray(value.history)) fail("CORRUPT");
    const people = new Set<string>(), prizes = new Map<string, Prize>(), names = new Set<string>();
    for (const p of value.people) {
      const normalized = person(p);
      if (p.id !== normalized.id || people.has(key(p.id))) fail("CORRUPT");
      people.add(key(p.id));
    }
    for (const p of value.prizes) {
      const normalized = prize(p);
      if (p.id !== normalized.id || prizes.has(p.id) || names.has(key(p.name))) fail("CORRUPT");
      prizes.set(p.id, p);
      names.add(key(p.name));
    }
    const owners = new Set<string>(), ids = new Set<string>(), totals = new Map<string, number>();
    function verify(d: Draw, confirmed: boolean) {
      const saved = prize(d.prize);
      const current = prizes.get(saved.id);
      if (!current || typeof d.id !== "string" || !d.id || ids.has(d.id) ||
          !Array.isArray(d.winners) || !d.winners.length ||
          typeof d.createdAt !== "string" || !Number.isFinite(Date.parse(d.createdAt)) ||
          (confirmed ? typeof d.confirmedAt !== "string" || !Number.isFinite(Date.parse(d.confirmedAt))
                     : d.confirmedAt !== undefined)) fail("CORRUPT");
      ids.add(d.id);
      const count = (totals.get(saved.id) ?? 0) + d.winners.length;
      if (count > (current.capacity ?? Infinity)) fail("CORRUPT");
      totals.set(saved.id, count);
      for (const p of d.winners) {
        const id = key(person(p).id);
        if (!people.has(id) || owners.has(id)) fail("CORRUPT");
        owners.add(id);
      }
    }
    for (const d of value.history) verify(d, true);
    if (value.pending !== null) verify(value.pending, false);
    return value;
  } catch { return fail("CORRUPT"); }
}

// Partial Fisher–Yates, with rejection of the biased tail of 2^32.
// Never substitute Math.random or choose by the display ball's position.
function sample(pool: Person[], count: number): { id: string; winners: Person[] } {
  try {
    const random = globalThis.crypto;
    const token = random.getRandomValues(new Uint8Array(16));
    const id = Array.from(token, n => n.toString(16).padStart(2, "0")).join("");
    const words = new Uint32Array(Math.min(count + 2, 128));
    let cursor = words.length;
    for (let i = 0; i < count; i++) {
      const range = pool.length - i;
      const limit = Math.floor(0x100000000 / range) * range;
      let raw: number;
      do {
        if (cursor === words.length) { random.getRandomValues(words); cursor = 0; }
        raw = words[cursor++];
      } while (raw >= limit);
      const j = i + raw % range;
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return { id, winners: pool.slice(0, count).map(p => ({ ...p })) };
  } catch { return fail("CRYPTO"); }
}

const STORE = "event";
const CURRENT = "current";
const INITIAL: State = { revision: 0, people: [], prizes: [], pending: null, history: [] };

function connect(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let cancelled = false;
    const unavailable = () => { cancelled = true; reject(new LedgerError("STORAGE")); };
    try {
      const open = indexedDB.open(dbName, 1);
      open.onupgradeneeded = e => {
        if (cancelled || e.oldVersion !== 0) { open.transaction?.abort(); return; }
        open.result.createObjectStore(STORE).add(INITIAL, CURRENT);
      };
      open.onerror = open.onblocked = unavailable;
      open.onsuccess = () => {
        const db = open.result;
        if (cancelled) { db.close(); return; }
        db.onversionchange = () => db.close();
        resolve(db);
      };
    } catch { unavailable(); }
  });
}

type Change = (state: State) => void | false;
export function createLedger(dbName = "meow-lotto-live-v1") {
  async function transact(change?: Change, expected?: number): Promise<State> {
    const db = await connect(dbName);
    try {
      return await new Promise<State>((resolve, reject) => {
        const tx = change ? db.transaction(STORE, "readwrite", { durability: "strict" })
                          : db.transaction(STORE, "readonly");
        let result: State, failure: LedgerError | undefined;
        tx.oncomplete = () => failure ? reject(failure) : resolve(result);
        tx.onabort = () => reject(failure ?? new LedgerError("STORAGE"));
        const store = tx.objectStore(STORE);
        const request = store.get(CURRENT);
        request.onsuccess = () => {
          // Stay synchronous in the transaction. The calling UI only sees a
          // result after oncomplete, never after just the put request.
          try {
            result = checked(request.result);
            if (expected !== undefined && expected !== result.revision) fail("STALE");
            if (change && change(result) !== false) {
              result.revision++;
              store.put(result, CURRENT);
            }
          } catch (e) {
            failure = e instanceof LedgerError ? e : new LedgerError("STORAGE");
            tx.abort();
          }
        };
      });
    } catch (e) {
      throw e instanceof LedgerError ? e : new LedgerError("STORAGE");
    } finally { db.close(); }
  }

  function edit(change: Change, expected?: number) {
    return transact(state => {
      if (state.pending) fail("PENDING");
      return change(state);
    }, expected);
  }

  return {
    read: () => transact(),
    async replacePeople(inputs: Person[], expected?: number) {
      const rows = roster(inputs);
      return edit(state => {
        if (state.history.length) fail("HAS_HISTORY");
        state.people = rows;
      }, expected);
    },
    async addPeople(inputs: Person[], expected?: number) {
      const rows = roster(inputs);
      return edit(state => {
        const existing = new Set(state.people.map(p => key(p.id)));
        if (rows.some(p => existing.has(key(p.id)))) fail("DUPLICATE_ID");
        state.people = state.people.concat(rows);
      }, expected);
    },
    // Only an exact spelling edits an ID. A normalized alias cannot overwrite it.
    async savePerson(input: Person, expected?: number) {
      const row = person(input);
      return edit(state => {
        const i = state.people.findIndex(p => key(p.id) === key(row.id));
        if (i < 0) state.people.push(row);
        else if (state.people[i].id !== row.id) fail("DUPLICATE_ID");
        else state.people[i] = row;
      }, expected);
    },
    deletePerson(id: string, expected?: number) {
      return edit(state => {
        const i = state.people.findIndex(p => p.id === id);
        if (i < 0) fail("NOT_FOUND");
        if (state.history.some(d => d.winners.some(p => p.id === id))) fail("HAS_HISTORY");
        state.people.splice(i, 1);
      }, expected);
    },
    async savePrize(input: Prize, expected?: number) {
      const row = prize(input);
      return edit(state => {
        if (state.prizes.some(p => p.id !== row.id && (key(p.name) === key(row.name) ||
            key(p.id) === key(row.id)))) fail("DUPLICATE_PRIZE");
        if (row.capacity !== undefined && row.capacity < used(state, row.id)) fail("CAPACITY");
        const i = state.prizes.findIndex(p => p.id === row.id);
        if (i < 0) state.prizes.push(row);
        else state.prizes[i] = row;
      }, expected);
    },
    deletePrize(id: string, expected?: number) {
      return edit(state => {
        const i = state.prizes.findIndex(p => p.id === id);
        if (i < 0) fail("NOT_FOUND");
        if (used(state, id)) fail("HAS_HISTORY");
        state.prizes.splice(i, 1);
      }, expected);
    },
    begin(prizeId: string, count: number, expected?: number) {
      return edit(state => {
        if (!positive(count)) fail("INVALID_COUNT");
        const selected = state.prizes.find(p => p.id === prizeId);
        if (!selected) fail("NOT_FOUND");
        if (count > (selected.capacity ?? Infinity) - used(state, selected.id)) fail("CAPACITY");
        const pool = eligible(state);
        if (count > pool.length) fail("EXHAUSTED");
        const result = sample(pool, count);
        if (state.history.some(d => d.id === result.id)) fail("CRYPTO");
        state.pending = { ...result, prize: { ...selected }, createdAt: new Date().toISOString() };
      }, expected);
    },
    confirm(drawId: string) {
      return transact(state => {
        // A retry (including from a second tab) must not touch a newer draw.
        if (state.history.some(d => d.id === drawId)) return false;
        if (!state.pending || state.pending.id !== drawId) fail("STALE");
        state.history.push({ ...state.pending, confirmedAt: new Date().toISOString() });
        state.pending = null;
      });
    },
    cancel(drawId: string) {
      return transact(state => {
        if (!state.pending || state.pending.id !== drawId) fail("STALE");
        state.pending = null;
      });
    }
  };
}

export const ledger = createLedger();
