/**
 * Three-way merge for project sync conflicts.
 *
 * When a push is rejected as stale (the agent saved newer revisions
 * while the user kept editing locally), the studio reloads the remote
 * project and merges it with local edits against the last synced base:
 *
 *  - field changed only locally  -> local wins
 *  - field changed only remotely -> remote wins
 *  - field changed on both sides -> remote wins (the agent's edit is
 *    the newer authoritative change; the user's edit remains undoable)
 *  - entity deleted locally      -> deleted (explicit user act)
 *  - entity deleted remotely     -> deleted unless edited locally
 *  - new entities on either side -> kept (union, matched by `id`)
 *
 * Arrays of id-bearing entities (clips, texts, captions, markers,
 * keyframes) merge per entity; other arrays take the remote side when
 * both changed.
 */

// deno-lint-ignore no-explicit-any
type Any = any;
type AnyObj = Record<string, Any>;

const isObj = (v: unknown): v is Record<string, Any> => v !== null && typeof v === 'object' && !Array.isArray(v);
const eq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const hasId = (v: unknown): v is Record<string, Any> =>
  isObj(v) && typeof (v as Record<string, unknown>).id === 'string';
const allHaveId = (arr: unknown[]): boolean => arr.every(hasId);

function mergeArraysById(base: Any[], remote: Any[], local: Any[]): Any[] {
  const byId = (arr: Any[]) => new Map(arr.map((x) => [x.id as string, x] as const));
  const bm = byId(base);
  const rm = byId(remote);
  const lm = byId(local);
  const out: Any[] = [];

  for (const [id, r] of rm) {
    if (lm.has(id)) {
      const l = lm.get(id);
      out.push(bm.has(id) ? mergeValues(bm.get(id), r, l) : eq(l, r) ? l : r);
    } else if (!bm.has(id)) {
      out.push(r); // new remotely
    }
    // else: deleted locally -> stays deleted
  }
  for (const [id, l] of lm) {
    if (rm.has(id)) continue;
    if (bm.has(id)) {
      // Deleted remotely: keep only if edited locally since base.
      if (!eq(l, bm.get(id))) out.push(l);
    } else {
      out.push(l); // new locally
    }
  }
  return out;
}

function mergeObjects(base: AnyObj, remote: AnyObj, local: AnyObj): AnyObj {
  const out: AnyObj = {};
  const keys = new Set([...Object.keys(base), ...Object.keys(remote), ...Object.keys(local)]);
  for (const k of keys) {
    const inB = k in base;
    const inR = k in remote;
    const inL = k in local;
    if (!inL) {
      // Deleted locally (or only exists remotely).
      if (!inB && inR) out[k] = remote[k];
      continue;
    }
    if (!inR) {
      // Deleted remotely: keep the local value only when edited since base.
      if (inB && eq(local[k], base[k])) continue;
      out[k] = local[k];
      continue;
    }
    out[k] = mergeValues(base[k], remote[k], local[k]);
  }
  return out;
}

function mergeValues(base: Any, remote: Any, local: Any): Any {
  if (eq(local, base)) return remote;
  if (eq(remote, base)) return local;
  if (isObj(base) && isObj(remote) && isObj(local)) return mergeObjects(base, remote, local);
  if (Array.isArray(base) && Array.isArray(remote) && Array.isArray(local)) {
    if (allHaveId(base) && allHaveId(remote) && allHaveId(local)) return mergeArraysById(base, remote, local);
    return remote;
  }
  return remote;
}

/**
 * Merge `remote` (server now) and `local` (studio now) against the last
 * synced `base`. Always returns a fresh project-shaped object.
 */
export function mergeProjects(base: unknown, remote: unknown, local: unknown): Record<string, Any> {
  const merged = mergeValues(base ?? {}, remote ?? {}, local ?? {});
  return isObj(merged) ? merged : {};
}
