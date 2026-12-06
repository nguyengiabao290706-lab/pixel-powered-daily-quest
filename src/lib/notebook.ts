// Notebook rules: how a Notion page becomes editable rows, and which Notion changes a save makes.
// Pure and client-safe, so it is shared by the editor, the server functions and the tests.
import { z } from "zod";

/* ---------- inline text ---------- */

export const MARKS = ["b", "i", "u", "s", "c", "h"] as const;
export type Mark = (typeof MARKS)[number];

const on = z.literal(true).optional();
export const spanSchema = z.object({
  text: z.string().max(20000),
  b: on,
  i: on,
  u: on,
  s: on,
  c: on,
  h: on,
  href: z.string().max(2000).optional(),
});
export type Span = z.infer<typeof spanSchema>;

function sameFormat(a: Span, b: Span): boolean {
  return MARKS.every((m) => !!a[m] === !!b[m]) && (a.href ?? "") === (b.href ?? "");
}

/** Drops empty pieces and joins neighbours that look the same. */
export function normalizeSpans(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const s of spans) {
    if (!s.text) continue;
    const last = out.at(-1);
    if (last && sameFormat(last, s)) last.text += s.text;
    else {
      const copy: Span = { text: s.text };
      for (const m of MARKS) if (s[m]) copy[m] = true;
      if (s.href) copy.href = s.href;
      out.push(copy);
    }
  }
  return out;
}

export const spanText = (spans: Span[]): string => spans.map((s) => s.text).join("");

export function sliceSpans(spans: Span[], from: number, to = Infinity): Span[] {
  const out: Span[] = [];
  let pos = 0;
  for (const s of spans) {
    const start = Math.max(from, pos);
    const end = Math.min(to, pos + s.text.length);
    if (end > start) out.push({ ...s, text: s.text.slice(start - pos, end - pos) });
    pos += s.text.length;
  }
  return normalizeSpans(out);
}

export function insertText(spans: Span[], at: number, text: string): Span[] {
  const before = sliceSpans(spans, 0, at);
  const last = before.at(-1);
  if (last) last.text += text;
  else before.push({ text });
  return normalizeSpans([...before, ...sliceSpans(spans, at)]);
}

/** Bold, italic and friends: on for the whole selection unless it already all has it. */
export function toggleMark(spans: Span[], from: number, to: number, mark: Mark): Span[] {
  const mid = sliceSpans(spans, from, to);
  const all = mid.length > 0 && mid.every((s) => s[mark]);
  const next = mid.map((s) => {
    const copy: Span = { ...s };
    if (all) delete copy[mark];
    else copy[mark] = true;
    return copy;
  });
  return normalizeSpans([...sliceSpans(spans, 0, from), ...next, ...sliceSpans(spans, to)]);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const asObj = (v: unknown): Record<string, unknown> => (isObj(v) ? v : {});
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asStr = (v: unknown): string => (typeof v === "string" ? v : "");

/** Notion rich text to spans. `lossless` is false when Notion holds formatting the app cannot keep. */
export function fromRichText(raw: unknown): { spans: Span[]; lossless: boolean } {
  let lossless = true;
  const spans: Span[] = [];
  for (const item of asArr(raw)) {
    const it = asObj(item);
    const a = asObj(it["annotations"]);
    const color = asStr(a["color"]) || "default";
    if (it["type"] !== "text" || (color !== "default" && color !== "yellow_background")) lossless = false;
    const span: Span = { text: asStr(it["plain_text"]) || asStr(asObj(it["text"])["content"]) };
    if (a["bold"] === true) span.b = true;
    if (a["italic"] === true) span.i = true;
    if (a["underline"] === true) span.u = true;
    if (a["strikethrough"] === true) span.s = true;
    if (a["code"] === true) span.c = true;
    if (color === "yellow_background") span.h = true;
    const href = asStr(asObj(asObj(it["text"])["link"])["url"]);
    if (href) span.href = href;
    spans.push(span);
  }
  return { spans: normalizeSpans(spans), lossless };
}

export function toRichText(spans: Span[]): unknown[] {
  const out: unknown[] = [];
  for (const s of normalizeSpans(spans)) {
    for (let i = 0; i < s.text.length; i += 2000) {
      out.push({
        type: "text",
        text: { content: s.text.slice(i, i + 2000), link: s.href ? { url: s.href } : null },
        annotations: {
          bold: !!s.b,
          italic: !!s.i,
          underline: !!s.u,
          strikethrough: !!s.s,
          code: !!s.c,
          color: s.h ? "yellow_background" : "default",
        },
      });
    }
  }
  return out;
}

/* ---------- blocks and rows ---------- */

export const EDITABLE_TYPES = [
  "paragraph",
  "heading_1",
  "heading_2",
  "heading_3",
  "heading_4",
  "bulleted_list_item",
  "numbered_list_item",
  "to_do",
  "quote",
  "callout",
  "toggle",
  "code",
  "divider",
] as const;
export type EditableType = (typeof EDITABLE_TYPES)[number];
const EDITABLE = new Set<string>(EDITABLE_TYPES);
export const isEditableType = (t: string): t is EditableType => EDITABLE.has(t);

/** Types Notion lets other blocks sit inside. */
const PARENTABLE = new Set<string>(["paragraph", "bulleted_list_item", "numbered_list_item", "to_do", "quote", "callout", "toggle"]);
/** Pressing Enter in these continues the same kind of line. */
const CONTINUES = new Set<string>(["bulleted_list_item", "numbered_list_item", "to_do"]);

export type FixedView =
  | { kind: "image"; url: string; caption: string }
  | { kind: "page"; title: string }
  | { kind: "table"; header: boolean; rows: string[][] }
  | { kind: "row"; cells: string[] }
  | { kind: "other"; label: string };

/** One Notion block as the app reads it. */
export interface NoteBlock {
  id: string;
  type: string;
  spans: Span[];
  checked?: boolean;
  /** Text holds Notion-only formatting, so it is shown but not editable. */
  locked?: boolean;
  /** Not editable here and cannot be rebuilt (images, tables, sub-pages...). */
  fixed?: boolean;
  view?: FixedView;
  icon?: string;
  hasChildren: boolean;
}

/** One line of the editor: a block plus how deep it is nested. */
export interface Row extends Omit<NoteBlock, "id" | "hasChildren"> {
  key: string;
  id?: string;
  depth: number;
  /** Had blocks inside it when loaded, so it can keep holding them. */
  kids?: boolean;
}

const pretty = (type: string): string => type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function fromNotionBlock(raw: unknown): NoteBlock {
  const b = asObj(raw);
  const type = asStr(b["type"]);
  const body = asObj(b[type]);
  const block: NoteBlock = { id: asStr(b["id"]), type, spans: [], hasChildren: b["has_children"] === true };
  if (isEditableType(type)) {
    if (type === "divider") return block;
    const { spans, lossless } = fromRichText(body["rich_text"]);
    block.spans = spans;
    if (!lossless) block.locked = true;
    if (type === "to_do") block.checked = body["checked"] === true;
    if (type === "callout") {
      const emoji = asStr(asObj(body["icon"])["emoji"]);
      if (emoji) block.icon = emoji;
    }
    return block;
  }
  block.fixed = true;
  if (type === "image") {
    const url = asStr(asObj(body["file"])["url"]) || asStr(asObj(body["external"])["url"]);
    block.view = { kind: "image", url, caption: spanText(fromRichText(body["caption"]).spans) };
  } else if (type === "child_page") {
    block.view = { kind: "page", title: asStr(body["title"]) };
  } else if (type === "table") {
    block.view = { kind: "table", header: body["has_column_header"] === true, rows: [] };
  } else if (type === "table_row") {
    block.view = { kind: "row", cells: asArr(body["cells"]).map((c) => spanText(fromRichText(c).spans)) };
  } else {
    block.view = { kind: "other", label: type === "child_database" ? "Database" : pretty(type || "block") };
  }
  return block;
}

/** Which loaded blocks still need their inner blocks fetched. */
export const needsChildren = (b: NoteBlock): boolean => b.hasChildren && (!b.fixed || b.type === "table");

/** Flattens a page's blocks into nested rows, top to bottom. */
export function assembleRows(rootId: string, byParent: Record<string, NoteBlock[]>): Row[] {
  const rows: Row[] = [];
  const walk = (parentId: string, depth: number) => {
    for (const b of byParent[parentId] ?? []) {
      const { id, hasChildren: _has, ...rest } = b;
      const row: Row = { ...rest, key: id, id, depth };
      const inner = byParent[id];
      if (b.type === "table" && row.view?.kind === "table") {
        row.view = { ...row.view, rows: (inner ?? []).flatMap((r) => (r.view?.kind === "row" ? [r.view.cells] : [])) };
        rows.push(row);
        continue;
      }
      if (inner?.length && !b.fixed) row.kids = true;
      rows.push(row);
      if (!b.fixed) walk(id, depth + 1);
    }
  };
  walk(rootId, 0);
  return rows;
}

const canParent = (row: Row): boolean => !row.fixed && (PARENTABLE.has(row.type) || !!row.kids);

/** Index of each row's parent row, or -1 at the top level. */
export function parentIndexes(rows: Row[]): number[] {
  const out: number[] = [];
  const stack: number[] = [];
  rows.forEach((row, i) => {
    stack.length = Math.min(stack.length, row.depth);
    out.push(stack.at(-1) ?? -1);
    stack[row.depth] = i;
  });
  return out;
}

/** Keeps nesting legal: no row deeper than one step inside a row that can hold it. */
export function normalizeRows(rows: Row[]): Row[] {
  const stack: Row[] = [];
  return rows.map((row) => {
    let depth = Math.max(0, Math.min(row.depth, stack.length));
    while (depth > 0) {
      const parent = stack[depth - 1];
      if (parent && canParent(parent)) break;
      depth--;
    }
    const next = depth === row.depth ? row : { ...row, depth };
    stack.length = depth;
    stack[depth] = next;
    return next;
  });
}

/** First index after `i` and everything nested inside it. */
export function subtreeEnd(rows: Row[], i: number): number {
  const depth = rows[i]?.depth ?? 0;
  let j = i + 1;
  while (j < rows.length && (rows[j]?.depth ?? 0) > depth) j++;
  return j;
}

function shift(rows: Row[], i: number, by: number): Row[] {
  const end = subtreeEnd(rows, i);
  return rows.map((r, j) => (j >= i && j < end ? { ...r, depth: r.depth + by } : r));
}

export function indentRow(rows: Row[], i: number): Row[] | null {
  const row = rows[i];
  if (!row) return null;
  let j = i - 1;
  while (j >= 0 && (rows[j]?.depth ?? 0) > row.depth) j--;
  const prev = rows[j];
  if (!prev || prev.depth !== row.depth || !canParent(prev)) return null;
  return shift(rows, i, 1);
}

export function outdentRow(rows: Row[], i: number): Row[] | null {
  const row = rows[i];
  if (!row || row.depth === 0) return null;
  return normalizeRows(shift(rows, i, -1));
}

export function setRowType(rows: Row[], i: number, type: EditableType): Row[] {
  return normalizeRows(
    rows.map((r, j) => {
      if (j !== i) return r;
      const { checked: _c, icon: _i, ...rest } = r;
      return {
        ...rest,
        type,
        spans: type === "divider" ? [] : r.spans,
        ...(type === "to_do" ? { checked: false } : {}),
        ...(type === "callout" ? { icon: r.icon ?? "💡" } : {}),
      };
    }),
  );
}

export interface Caret {
  key: string;
  offset: number;
}

/** Enter: cut the row at the caret. Returns the new rows and where the caret goes. */
export function splitRow(rows: Row[], i: number, offset: number, newKey: string): { rows: Row[]; caret: Caret } | null {
  const row = rows[i];
  if (!row || row.fixed) return null;
  const length = spanText(row.spans).length;
  if (length === 0 && row.type !== "paragraph") {
    const out = row.depth > 0 && CONTINUES.has(row.type) ? outdentRow(rows, i) : setRowType(rows, i, "paragraph");
    return out ? { rows: out, caret: { key: row.key, offset: 0 } } : null;
  }
  const type: EditableType = CONTINUES.has(row.type) && isEditableType(row.type) ? row.type : "paragraph";
  const fresh = (depth: number, spans: Span[]): Row => ({
    key: newKey,
    type,
    spans,
    depth,
    ...(type === "to_do" ? { checked: false } : {}),
  });
  if (offset === 0 && length > 0) {
    return { rows: [...rows.slice(0, i), fresh(row.depth, []), ...rows.slice(i)], caret: { key: row.key, offset: 0 } };
  }
  // A row with lines inside it gets the new line as its first inner line, so nothing changes owner.
  const inside = subtreeEnd(rows, i) > i + 1;
  const head: Row = { ...row, spans: sliceSpans(row.spans, 0, offset) };
  const tail = fresh(inside ? row.depth + 1 : row.depth, sliceSpans(row.spans, offset));
  return { rows: normalizeRows([...rows.slice(0, i), head, tail, ...rows.slice(i + 1)]), caret: { key: newKey, offset: 0 } };
}

/** Backspace at the very start of a row. */
export function backspaceRow(rows: Row[], i: number): { rows: Row[]; caret: Caret | null } | null {
  const row = rows[i];
  if (!row || row.fixed) return null;
  if (row.type !== "paragraph" && isEditableType(row.type)) {
    return { rows: setRowType(rows, i, "paragraph"), caret: { key: row.key, offset: 0 } };
  }
  if (row.depth > 0) {
    const out = outdentRow(rows, i);
    return out ? { rows: out, caret: { key: row.key, offset: 0 } } : null;
  }
  const prev = rows[i - 1];
  if (!prev) return null;
  const without = normalizeRows([...rows.slice(0, i), ...rows.slice(i + 1)]);
  const empty = row.spans.length === 0;
  if (prev.fixed || prev.locked || prev.type === "divider") {
    return empty ? { rows: without, caret: null } : null;
  }
  const at = spanText(prev.spans).length;
  const merged = without.map((r) => (r.key === prev.key ? { ...r, spans: normalizeSpans([...prev.spans, ...row.spans]) } : r));
  return { rows: merged, caret: { key: prev.key, offset: at } };
}

/** The number shown next to each numbered line, keyed by row index. */
export function listNumbers(rows: Row[]): Map<number, number> {
  const out = new Map<number, number>();
  const counters: number[] = [];
  rows.forEach((row, i) => {
    counters.length = row.depth + 1;
    if (row.type === "numbered_list_item") {
      const n = (counters[row.depth] ?? 0) + 1;
      counters[row.depth] = n;
      out.set(i, n);
    } else counters[row.depth] = 0;
  });
  return out;
}

/* ---------- saving: what changes in Notion ---------- */

export const notionId = z.string().regex(/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i);
export const isNotionId = (v: unknown): v is string => notionId.safeParse(v).success;

const refSchema = z.union([z.object({ id: notionId }), z.object({ key: z.string().min(1).max(64) })]);
const newBlockSchema = z.object({
  key: z.string().min(1).max(64),
  type: z.enum(EDITABLE_TYPES),
  spans: z.array(spanSchema).max(300),
  checked: z.boolean().optional(),
  icon: z.string().max(16).optional(),
});
export const saveOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("update"),
    id: notionId,
    type: z.enum(EDITABLE_TYPES),
    spans: z.array(spanSchema).max(300).optional(),
    checked: z.boolean().optional(),
  }),
  z.object({ op: z.literal("append"), parent: refSchema, after: refSchema.nullable(), children: z.array(newBlockSchema).min(1).max(1000) }),
  z.object({ op: z.literal("delete"), id: notionId }),
]);
export type SaveOp = z.infer<typeof saveOpSchema>;
type Ref = z.infer<typeof refSchema>;
export type NewBlock = z.infer<typeof newBlockSchema>;

/** The Notion body for a brand-new block. */
export function toNotionBlock(b: Pick<NewBlock, "type" | "spans" | "checked" | "icon">): Record<string, unknown> {
  if (b.type === "divider") return { type: "divider", divider: {} };
  const body: Record<string, unknown> = { rich_text: toRichText(b.spans) };
  if (b.type === "to_do") body["checked"] = !!b.checked;
  if (b.type === "callout") body["icon"] = { type: "emoji", emoji: b.icon || "💡" };
  if (b.type === "code") body["language"] = "plain text";
  return { type: b.type, [b.type]: body };
}

/** Longest run of items that are already in their Notion order; the rest must be rebuilt. */
function inOrder(order: number[]): boolean[] {
  const n = order.length;
  const len = new Array<number>(n).fill(1);
  const prev = new Array<number>(n).fill(-1);
  let best = -1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if ((order[j] ?? 0) < (order[i] ?? 0) && (len[j] ?? 0) + 1 > (len[i] ?? 0)) {
        len[i] = (len[j] ?? 0) + 1;
        prev[i] = j;
      }
    }
    if (best < 0 || (len[i] ?? 0) > (len[best] ?? 0)) best = i;
  }
  const keep = new Array<boolean>(n).fill(false);
  for (let i = best; i >= 0; i = prev[i] ?? -1) keep[i] = true;
  return keep;
}

export type Plan = { ok: true; ops: SaveOp[] } | { ok: false; reason: "fixed" };

/**
 * Compares the note as Notion last had it (`base`) with the note on screen (`next`).
 * A block is kept (and only updated) when it still has the same kind, the same owner and
 * the same order; anything else is rebuilt, because Notion cannot move or retype a block.
 * Images, tables and other Notion-only blocks cannot be rebuilt, so a change that would
 * need it is refused.
 */
export function computePlan(base: Row[], next: Row[]): Plan {
  const baseParents = parentIndexes(base);
  const info = new Map<string, { parentId: string | null; index: number; row: Row }>();
  base.forEach((row, i) => {
    if (!row.id) return;
    const p = baseParents[i] ?? -1;
    info.set(row.id, { parentId: p < 0 ? null : (base[p]?.id ?? null), index: i, row });
  });

  const parents = parentIndexes(next);
  const childrenOf = new Map<number, number[]>();
  parents.forEach((p, i) => childrenOf.set(p, [...(childrenOf.get(p) ?? []), i]));

  const kept = new Array<boolean>(next.length).fill(false);
  const seen = new Set<string>();
  const decide = (container: number, containerKept: boolean) => {
    const kids = childrenOf.get(container) ?? [];
    if (containerKept) {
      const containerId = container < 0 ? null : (next[container]?.id ?? null);
      const cands = kids.filter((k) => {
        const id = next[k]?.id;
        const b = id ? info.get(id) : undefined;
        if (!id || !b || seen.has(id) || b.parentId !== containerId || b.row.type !== next[k]?.type) return false;
        seen.add(id);
        return true;
      });
      const keep = inOrder(cands.map((k) => info.get(next[k]?.id ?? "")?.index ?? 0));
      cands.forEach((k, n) => (kept[k] = keep[n] ?? false));
    }
    for (const k of kids) decide(k, kept[k] ?? false);
  };
  decide(-1, true);

  if (next.some((row, i) => !kept[i] && (row.fixed || row.locked || !isEditableType(row.type)))) {
    return { ok: false, reason: "fixed" };
  }

  const ops: SaveOp[] = [];
  const emit = (container: number, parent: Ref | null) => {
    let after: Ref | null = null;
    let run: number[] = [];
    const flush = () => {
      if (!run.length || !parent) return;
      const made = run;
      run = [];
      ops.push({
        op: "append",
        parent,
        after,
        children: made.map((k) => {
          const r = next[k] as Row;
          return {
            key: r.key,
            type: r.type as EditableType,
            spans: normalizeSpans(r.spans),
            ...(r.type === "to_do" ? { checked: !!r.checked } : {}),
            ...(r.icon ? { icon: r.icon } : {}),
          };
        }),
      });
      after = { key: (next[made.at(-1) ?? 0] as Row).key };
      for (const k of made) emit(k, { key: (next[k] as Row).key });
    };
    for (const k of childrenOf.get(container) ?? []) {
      const row = next[k] as Row;
      if (!kept[k] || !row.id) {
        run.push(k);
        continue;
      }
      flush();
      const was = info.get(row.id)?.row;
      if (was && !row.fixed && row.type !== "divider" && isEditableType(row.type)) {
        const text = !row.locked && JSON.stringify(normalizeSpans(row.spans)) !== JSON.stringify(normalizeSpans(was.spans));
        const tick = row.type === "to_do" && !!row.checked !== !!was.checked;
        if (text || tick) {
          ops.push({
            op: "update",
            id: row.id,
            type: row.type,
            ...(text ? { spans: normalizeSpans(row.spans) } : {}),
            ...(row.type === "to_do" ? { checked: !!row.checked } : {}),
          });
        }
      }
      after = { id: row.id };
      emit(k, { id: row.id });
    }
    flush();
  };
  // The page itself is the top container; the server fills in its id for `root`.
  emit(-1, { key: ROOT });

  const keptIds = new Set<string>();
  next.forEach((row, i) => {
    if (kept[i] && row.id) keptIds.add(row.id);
  });
  for (const [id, b] of info) {
    if (!keptIds.has(id) && (b.parentId === null || keptIds.has(b.parentId))) ops.push({ op: "delete", id });
  }
  return { ok: true, ops };
}

/** Stands for the page itself in a save. */
export const ROOT = "@page";

/* ---------- the shelf ---------- */

export interface PageInfo {
  id: string;
  title: string;
  parentId: string | null;
  icon?: string;
  edited: string;
  created: string;
}

export interface PageMeta extends PageInfo {
  url: string;
  editedBy: string;
}

/** Top-level pages are notebooks; pages inside them are listed oldest first, like chapters. */
export function buildShelf(pages: PageInfo[]): { roots: PageInfo[]; childrenOf: Map<string, PageInfo[]> } {
  const ids = new Set(pages.map((p) => p.id));
  const byAge = [...pages].sort((a, b) => a.created.localeCompare(b.created));
  const roots: PageInfo[] = [];
  const childrenOf = new Map<string, PageInfo[]>();
  for (const p of byAge) {
    if (p.parentId && ids.has(p.parentId)) childrenOf.set(p.parentId, [...(childrenOf.get(p.parentId) ?? []), p]);
    else roots.push(p);
  }
  return { roots, childrenOf };
}
