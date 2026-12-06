import { defaultFocus } from "./focus";
import { DEFAULT_STATE, parseState, type QuestState } from "./quest";

export interface CloudProgress {
  state: QuestState;
  revision: number;
}
export interface ProgressStore {
  read: () => Promise<CloudProgress | null>;
  write: (state: QuestState, revision: number | null) => Promise<CloudProgress | null>;
}
export function equal(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const keyed = (v: unknown): v is Array<Record<string, unknown> & { id: string }> =>
  Array.isArray(v) && v.every((x: unknown) => object(x) && typeof x["id"] === "string");

/** Three-way merge: independent edits survive; conflicting edits require a choice. */
export function mergeProgress(
  base: QuestState,
  local: QuestState,
  remote: QuestState,
  prefer: "local" | "remote" = "local",
) {
  const conflicts: string[] = [];
  function merge(b: unknown, l: unknown, r: unknown, path: string): unknown {
    if (equal(l, b)) return r;
    if (equal(r, b) || equal(l, r)) return l;
    if (keyed(l) && keyed(r) && (b === undefined || keyed(b))) {
      const toMap = (a: typeof l) => Object.fromEntries(a.map((x) => [x.id, x]));
      const result = merge(toMap(keyed(b) ? b : []), toMap(l), toMap(r), path);
      return object(result) ? Object.values(result) : [];
    }
    if (object(l) && object(r) && (b === undefined || object(b))) {
      const result: Record<string, unknown> = {};
      for (const key of new Set([
        ...Object.keys(object(b) ? b : {}),
        ...Object.keys(l),
        ...Object.keys(r),
      ])) {
        const next = merge(object(b) ? b[key] : undefined, l[key], r[key], `${path}.${key}`);
        if (next !== undefined) result[key] = next;
      }
      return result;
    }
    conflicts.push(path);
    return prefer === "local" ? l : r;
  }
  const state = parseState(JSON.stringify(merge(base, local, remote, "progress")));
  if (state === DEFAULT_STATE)
    throw new Error("Invalid merged progress; your saved copies are unchanged.");
  return { state, conflicts };
}

/** Compare-and-swap retries never replace a newer cloud revision blindly. */
export async function syncProgress(store: ProgressStore, base: QuestState, local: QuestState) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const remote = await store.read();
    const merged = mergeProgress(base, local, remote?.state ?? DEFAULT_STATE);
    if (merged.conflicts.length) return { ...merged, remote, saved: false as const };
    if (remote && equal(merged.state, remote.state))
      return { ...merged, remote, saved: true as const };
    const saved = await store.write(merged.state, remote?.revision ?? null);
    if (saved) return { ...merged, remote: saved, saved: true as const };
  }
  throw new Error(
    "Another device is saving. Retrying shortly; your changes are kept on this device.",
  );
}

export function hasProgress(state: QuestState): boolean {
  return !!(
    Object.keys(state.log).length ||
    state.journal.length ||
    Object.keys(state.titles).length ||
    Object.keys(state.extras).length ||
    !equal(state.focus, defaultFocus())
  );
}
