// Talks to the owner's Notion through the Lovable connector gateway. Server only.
import { ROOT, fromNotionBlock, toNotionBlock, toRichText, type NoteBlock, type PageInfo, type SaveOp } from "./notebook";

const GATEWAY = "https://connector-gateway.lovable.dev/notion/v1";
const VERSION = "2025-09-03";

export class NotionError extends Error {
  constructor(
    public status: number,
    body: string,
  ) {
    super(`Notion request failed [${status}]: ${body}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function notion(path: string, init: { method?: string; body?: unknown } = {}): Promise<Record<string, unknown>> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const notionKey = process.env["NOTION_API_KEY"];
  if (!lovableKey || !notionKey) throw new NotionError(500, "Notion is not connected to this project");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${GATEWAY}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": notionKey,
        "Notion-Version": VERSION,
        "Content-Type": "application/json",
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (res.ok) return (await res.json()) as Record<string, unknown>;
    const body = await res.text();
    // Notion asks callers to slow down with 429; a short wait and another try is what it expects.
    if ((res.status === 429 || res.status === 502 || res.status === 503) && attempt < 3) {
      const wait = Number(res.headers.get("retry-after")) || 0.6 * (attempt + 1);
      await sleep(Math.min(wait, 4) * 1000);
      continue;
    }
    console.error(`Notion ${init.method ?? "GET"} ${path} failed [${res.status}]: ${body}`);
    throw new NotionError(res.status, body);
  }
}

const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const plain = (richText: unknown): string => list(richText).map((t) => text(obj(t)["plain_text"])).join("");

function titleProperty(page: Record<string, unknown>): { name: string; title: string } {
  for (const [name, prop] of Object.entries(obj(page["properties"]))) {
    if (obj(prop)["type"] === "title") return { name, title: plain(obj(prop)["title"]) };
  }
  return { name: "title", title: "" };
}

function toPageInfo(page: Record<string, unknown>): PageInfo {
  const parent = obj(page["parent"]);
  const emoji = text(obj(page["icon"])["emoji"]);
  return {
    id: text(page["id"]),
    title: titleProperty(page).title,
    parentId: parent["type"] === "page_id" ? text(parent["page_id"]) : null,
    edited: text(page["last_edited_time"]),
    created: text(page["created_time"]),
    ...(emoji ? { icon: emoji } : {}),
  };
}

export async function listPages(): Promise<PageInfo[]> {
  const pages: PageInfo[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 20; i++) {
    const res = await notion("/search", {
      method: "POST",
      body: { filter: { property: "object", value: "page" }, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) },
    });
    for (const p of list(res["results"])) {
      const page = obj(p);
      if (page["in_trash"] !== true) pages.push(toPageInfo(page));
    }
    if (res["has_more"] !== true) break;
    cursor = text(res["next_cursor"]);
  }
  return pages;
}

export interface PageMeta extends PageInfo {
  url: string;
  editedBy: string;
}

export async function getPage(id: string): Promise<PageMeta> {
  const page = await notion(`/pages/${id}`);
  return { ...toPageInfo(page), url: text(page["url"]), editedBy: text(obj(page["last_edited_by"])["id"]) };
}

async function childrenOf(id: string): Promise<NoteBlock[]> {
  const blocks: NoteBlock[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 30; i++) {
    const res = await notion(`/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    for (const b of list(res["results"])) if (obj(b)["in_trash"] !== true) blocks.push(fromNotionBlock(b));
    if (res["has_more"] !== true) break;
    cursor = text(res["next_cursor"]);
  }
  return blocks;
}

export async function getBlocks(ids: string[]): Promise<Record<string, NoteBlock[]>> {
  const lists = await Promise.all(ids.map((id) => childrenOf(id)));
  return Object.fromEntries(ids.map((id, i) => [id, lists[i] ?? []]));
}

// The connection's own Notion identity: edits by it are this app's, anything else was made in Notion.
let appUserId: string | undefined;
async function appUser(): Promise<string> {
  if (!appUserId) appUserId = text((await notion("/users/me"))["id"]);
  return appUserId;
}

export type SaveResult =
  | { status: "saved"; created: Record<string, string>; edited: string }
  | { status: "conflict" }
  | { status: "failed"; created: Record<string, string>; missing: boolean };

/** Runs a save plan in order. Stops at the first failure and reports what was already made. */
export async function applyPlan(pageId: string, ops: SaveOp[], expected: string, force: boolean): Promise<SaveResult> {
  if (!force) {
    const [page, me] = await Promise.all([getPage(pageId), appUser()]);
    if (page.edited !== expected && page.editedBy !== me) return { status: "conflict" };
  }
  const created: Record<string, string> = { [ROOT]: pageId };
  const resolve = (ref: { id: string } | { key: string }): string | undefined => ("id" in ref ? ref.id : created[ref.key]);
  try {
    for (const op of ops) {
      if (op.op === "update") {
        const body: Record<string, unknown> = {};
        if (op.spans) body["rich_text"] = toRichText(op.spans);
        if (op.type === "to_do" && op.checked !== undefined) body["checked"] = op.checked;
        await notion(`/blocks/${op.id}`, { method: "PATCH", body: { [op.type]: body } });
      } else if (op.op === "delete") {
        try {
          await notion(`/blocks/${op.id}`, { method: "DELETE" });
        } catch (e) {
          if (!(e instanceof NotionError && e.status === 404)) throw e; // already gone in Notion
        }
      } else {
        const parent = resolve(op.parent);
        let after = op.after ? resolve(op.after) : undefined;
        if (!parent || (op.after && !after)) throw new NotionError(400, "save plan refers to a block that was not made");
        for (let i = 0; i < op.children.length; i += 100) {
          const chunk = op.children.slice(i, i + 100);
          const res = await notion(`/blocks/${parent}/children`, {
            method: "PATCH",
            body: { children: chunk.map(toNotionBlock), ...(after ? { after } : { position: { type: "start" } }) },
          });
          // Notion answers with the new blocks first, in the order they were sent.
          const made = list(res["results"]).slice(0, chunk.length);
          chunk.forEach((child, n) => {
            const b = obj(made[n]);
            if (b["type"] !== child.type || !text(b["id"])) throw new NotionError(500, "Notion returned unexpected new blocks");
            created[child.key] = text(b["id"]);
          });
          after = created[chunk.at(-1)?.key ?? ""];
        }
      }
    }
  } catch (e) {
    const { [ROOT]: _root, ...made } = created;
    return { status: "failed", created: made, missing: e instanceof NotionError && e.status === 404 };
  }
  const { [ROOT]: _root, ...made } = created;
  const page = await getPage(pageId).catch(() => null);
  return { status: "saved", created: made, edited: page?.edited ?? expected };
}

export async function createPage(parentId: string | null, title: string): Promise<PageMeta> {
  const page = await notion("/pages", {
    method: "POST",
    body: {
      parent: parentId ? { type: "page_id", page_id: parentId } : { type: "workspace", workspace: true },
      properties: { title: { title: toRichText([{ text: title }]) } },
    },
  });
  return { ...toPageInfo(page), url: text(page["url"]), editedBy: text(obj(page["last_edited_by"])["id"]) };
}

export async function renamePage(id: string, title: string): Promise<string> {
  const page = await notion(`/pages/${id}`);
  const res = await notion(`/pages/${id}`, {
    method: "PATCH",
    body: { properties: { [titleProperty(page).name]: { title: toRichText([{ text: title }]) } } },
  });
  return text(res["last_edited_time"]);
}

export async function trashPage(id: string): Promise<void> {
  await notion(`/pages/${id}`, { method: "PATCH", body: { in_trash: true } });
}
