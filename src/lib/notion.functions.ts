// Server functions behind the Notebook tab. Every one checks that the caller is the
// notebook's owner before touching Notion: the Notion connection belongs to one person.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

import { notionId, saveOpSchema } from "./notebook";
import { NotionError, applyPlan, createPage, getBlocks, getPage, listPages, renamePage, trashPage } from "./notion.server";

async function requireOwner(context: { supabase: SupabaseClient<Database>; userId: string }): Promise<void> {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "owner" });
  if (error || data !== true) throw new Error("notebook:forbidden");
}

/** Provider details stay in the server log; the browser only learns what kind of problem it was. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof NotionError) throw new Error(e.status === 404 ? "notebook:missing" : "notebook:unavailable");
    throw e;
  }
}

const title = z.string().trim().max(200);

export const listNotebookPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireOwner(context);
    return guarded(() => listPages());
  });

export const getNotePage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: notionId }).parse(d))
  .handler(async ({ data, context }) => {
    await requireOwner(context);
    return guarded(() => getPage(data.id));
  });

export const getNoteBlocks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(notionId).min(1).max(8) }).parse(d))
  .handler(async ({ data, context }) => {
    await requireOwner(context);
    return guarded(() => getBlocks(data.ids));
  });

export const saveNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({ pageId: notionId, ops: z.array(saveOpSchema).max(2000), expected: z.string().max(40), force: z.boolean() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireOwner(context);
    return guarded(() => applyPlan(data.pageId, data.ops, data.expected, data.force));
  });

export const createNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ parentId: notionId, title: title.refine((v) => v.length > 0, "Title is required") }).parse(d))
  .handler(async ({ data, context }) => {
    await requireOwner(context);
    return guarded(() => createPage(data.parentId, data.title));
  });

export const renameNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: notionId, title }).parse(d))
  .handler(async ({ data, context }) => {
    await requireOwner(context);
    return guarded(async () => ({ edited: await renamePage(data.id, data.title) }));
  });

export const trashNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: notionId }).parse(d))
  .handler(async ({ data, context }) => {
    await requireOwner(context);
    await guarded(() => trashPage(data.id));
    return { ok: true };
  });
