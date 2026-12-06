import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Bold,
  Check,
  ChevronDown,
  CloudCheck,
  Code,
  ExternalLink,
  Highlighter,
  Italic,
  Link2,
  ListPlus,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  Strikethrough,
  Trash2,
  Underline,
} from "lucide-react";
import { toast } from "sonner";

import { ChunkyButton } from "@/components/quest/parts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getNoteBlocks, getNotePage, renameNote, saveNote, trashNote } from "@/lib/notion.functions";
import {
  assembleRows,
  backspaceRow,
  computePlan,
  indentRow,
  isEditableType,
  listNumbers,
  needsChildren,
  normalizeRows,
  normalizeSpans,
  outdentRow,
  setRowType,
  sliceSpans,
  spanText,
  splitRow,
  subtreeEnd,
  toggleMark,
  type EditableType,
  type Mark,
  type NoteBlock,
  type PageMeta,
  type Row,
  type Span,
} from "@/lib/notebook";
import { cn } from "@/lib/utils";

interface NoteData {
  page: PageMeta;
  rows: Row[];
}

async function loadNote(pageId: string): Promise<NoteData> {
  const page = await getNotePage({ data: { id: pageId } });
  const byParent: Record<string, NoteBlock[]> = {};
  let pending = [pageId];
  let loaded = 0;
  while (pending.length > 0 && loaded < 500) {
    const batch = pending.slice(0, 8);
    pending = pending.slice(8);
    const result = await getNoteBlocks({ data: { ids: batch } });
    for (const id of batch) {
      const blocks = result[id] ?? [];
      byParent[id] = blocks;
      loaded += blocks.length;
      pending.push(...blocks.filter(needsChildren).map((b) => b.id));
    }
  }
  return { page, rows: assembleRows(pageId, byParent) };
}

export function NoteWorkspace({ pageId, onBack, onTrashed }: { pageId: string; onBack: () => void; onTrashed: () => void }) {
  const query = useQuery({
    queryKey: ["notebook-note", pageId],
    queryFn: () => loadNote(pageId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if (query.isPending) return <NoteLoading onBack={onBack} />;
  if (query.isError || !query.data) {
    return (
      <div className="chunky bg-card p-8 text-center">
        <p className="font-display text-[10px] leading-relaxed">This page couldn't load</p>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">It may have moved in Notion, or it is no longer shared with the connection.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ChunkyButton color="card" onClick={onBack}><ArrowLeft className="size-4" /> Back to shelf</ChunkyButton>
          <ChunkyButton color="butter" onClick={() => void query.refetch()}><RefreshCw className="size-4" /> Try again</ChunkyButton>
        </div>
      </div>
    );
  }

  return (
    <NoteEditor
      key={`${query.data.page.id}:${query.data.page.edited}`}
      initial={query.data}
      onBack={onBack}
      onRefresh={async () => { await query.refetch(); }}
      onTrashed={onTrashed}
    />
  );
}

function NoteLoading({ onBack }: { onBack: () => void }) {
  return (
    <div className="chunky bg-paper p-8 text-center">
      <LoaderCircle aria-hidden className="mx-auto size-8 animate-spin" />
      <p className="mt-3 font-display text-[9px]">Opening your Notion page...</p>
      <ChunkyButton color="card" className="mt-5" onClick={onBack}><ArrowLeft className="size-4" /> Back</ChunkyButton>
    </div>
  );
}

type SaveStatus = "saved" | "dirty" | "saving" | "error";
interface CaretRequest { key: string; offset: number }

function NoteEditor({ initial, onBack, onRefresh, onTrashed }: { initial: NoteData; onBack: () => void; onRefresh: () => Promise<void>; onTrashed: () => void }) {
  const counter = useRef(0);
  const newKey = useCallback(() => `new-${counter.current++}`, []);
  const blankRow = useCallback((): Row => ({ key: newKey(), type: "paragraph", spans: [], depth: 0 }), [newKey]);
  const [rows, setRows] = useState<Row[]>(() => initial.rows.length ? initial.rows : [blankRow()]);
  const [title, setTitle] = useState(initial.page.title);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [selection, setSelection] = useState<{ key: string; from: number; to: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const rowsRef = useRef(rows);
  const baseRef = useRef<Row[]>(initial.rows);
  const titleRef = useRef(title);
  const baseTitleRef = useRef(initial.page.title);
  const versionRef = useRef(initial.page.edited);
  const revisionRef = useRef(0);
  const savingRef = useRef(false);
  const inputRefs = useRef(new Map<string, HTMLTextAreaElement>());
  const caretRef = useRef<CaretRequest | null>(null);
  const queryClient = useQueryClient();
  const saveFn = useServerFn(saveNote);
  const renameFn = useServerFn(renameNote);
  const trashFn = useServerFn(trashNote);

  const changeRows = useCallback((next: Row[] | ((current: Row[]) => Row[])) => {
    const value = typeof next === "function" ? next(rowsRef.current) : next;
    rowsRef.current = value;
    revisionRef.current++;
    setRows(value);
    setStatus("dirty");
    setMessage("");
  }, []);

  const changeTitle = (value: string) => {
    titleRef.current = value;
    revisionRef.current++;
    setTitle(value);
    setStatus("dirty");
    setMessage("");
  };

  useEffect(() => {
    const caret = caretRef.current;
    if (!caret) return;
    const input = inputRefs.current.get(caret.key);
    if (input) {
      input.focus();
      input.setSelectionRange(caret.offset, caret.offset);
      caretRef.current = null;
    }
  }, [rows]);

  const save = useCallback(async (force = false) => {
    if (savingRef.current || needsReload) return;
    const snapshot = rowsRef.current;
    const snapshotTitle = titleRef.current.trim() || "Untitled note";
    const plan = computePlan(baseRef.current, snapshot);
    if (!plan.ok) {
      setStatus("error");
      setMessage("This edit would move a Notion-only block. Keep images and tables in place, then try again.");
      return;
    }
    if (plan.ops.length === 0 && snapshotTitle === baseTitleRef.current) {
      setStatus("saved");
      return;
    }
    savingRef.current = true;
    setStatus("saving");
    setMessage("");
    const savedRevision = revisionRef.current;
    try {
      let expected = versionRef.current;
      if (snapshotTitle !== baseTitleRef.current) {
        const renamed = await renameFn({ data: { id: initial.page.id, title: snapshotTitle } });
        expected = renamed.edited;
      }
      let created: Record<string, string> = {};
      if (plan.ops.length > 0) {
        const result = await saveFn({ data: { pageId: initial.page.id, ops: plan.ops, expected, force } });
        if (result.status === "conflict") {
          setConflict(true);
          setStatus("dirty");
          return;
        }
        if (result.status === "failed") {
          created = result.created;
          setStatus("error");
          setMessage(result.missing ? "A block disappeared in Notion. Reload this page before editing again." : "Notion saved only part of this edit. Reload before continuing so no blocks are duplicated.");
          if (Object.keys(created).length > 0) setNeedsReload(true);
          return;
        }
        created = result.created;
        versionRef.current = result.edited;
      } else {
        versionRef.current = expected;
      }
      const withIds = (items: Row[]) => items.map((row) => ({ ...row, ...(row.id || !created[row.key] ? {} : { id: created[row.key] }) }));
      const savedRows = withIds(snapshot);
      baseRef.current = savedRows;
      baseTitleRef.current = snapshotTitle;
      rowsRef.current = withIds(rowsRef.current);
      setRows(rowsRef.current);
      setStatus(revisionRef.current === savedRevision ? "saved" : "dirty");
      void queryClient.invalidateQueries({ queryKey: ["notebook-pages"] });
    } catch {
      setStatus("error");
      setMessage("Couldn't reach Notion. Your edits are still here; try saving again.");
    } finally {
      savingRef.current = false;
    }
  }, [initial.page.id, needsReload, queryClient, renameFn, saveFn]);

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (status !== "dirty" || conflict || needsReload) return;
    const timer = window.setTimeout(() => void saveRef.current(false), 1400);
    return () => window.clearTimeout(timer);
  }, [conflict, needsReload, rows, status, title]);

  const remove = async () => {
    if (!window.confirm("Move this page to Notion trash? You can restore it from Notion.")) return;
    setDeleting(true);
    try {
      await trashFn({ data: { id: initial.page.id } });
      await queryClient.invalidateQueries({ queryKey: ["notebook-pages"] });
      toast("Page moved to Notion trash");
      onTrashed();
    } catch {
      toast.error("The page couldn't be moved to trash.");
      setDeleting(false);
    }
  };

  const refresh = async () => {
    if ((status === "dirty" || status === "error") && !window.confirm("Load Notion's latest version? Unsaved edits on this screen will be replaced.")) return;
    await onRefresh();
  };

  const applyMark = (mark: Mark) => {
    if (!selection || selection.from === selection.to) return;
    const index = rowsRef.current.findIndex((r) => r.key === selection.key);
    const row = rowsRef.current[index];
    if (!row || row.fixed || row.locked) return;
    changeRows(rowsRef.current.map((r, i) => i === index ? { ...r, spans: toggleMark(r.spans, selection.from, selection.to, mark) } : r));
  };

  const applyLink = () => {
    if (!selection || selection.from === selection.to) return;
    const url = window.prompt("Paste a link for the selected text");
    if (!url) return;
    const index = rowsRef.current.findIndex((r) => r.key === selection.key);
    const row = rowsRef.current[index];
    if (!row) return;
    const linked = sliceSpans(row.spans, selection.from, selection.to).map((s) => ({ ...s, href: url }));
    changeRows(rowsRef.current.map((r, i) => i === index ? { ...r, spans: normalizeSpans([...sliceSpans(r.spans, 0, selection.from), ...linked, ...sliceSpans(r.spans, selection.to)]) } : r));
  };

  const statusLabel = status === "saving" ? "Saving to Notion..." : status === "dirty" ? "Unsaved changes" : status === "error" ? "Needs attention" : "All changes saved";

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <ChunkyButton color="card" onClick={onBack}><ArrowLeft aria-hidden className="size-4" strokeWidth={3} /> Shelf</ChunkyButton>
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className={cn("inline-flex items-center gap-1.5 text-base", status === "error" && "text-destructive")}>
            {status === "saving" ? <LoaderCircle className="size-4 animate-spin" /> : <CloudCheck className="size-4" />}
            {statusLabel}
          </span>
          <button type="button" title="Sync from Notion" aria-label="Sync from Notion" onClick={() => void refresh()} className="chunky-sm pressable grid size-10 place-items-center bg-butter"><RefreshCw className="size-4" /></button>
          <button type="button" title="Save to Notion" aria-label="Save to Notion" disabled={status === "saving" || needsReload} onClick={() => void save(false)} className="chunky-sm pressable grid size-10 place-items-center bg-mint disabled:opacity-50"><Save className="size-4" /></button>
          <a href={initial.page.url} target="_blank" rel="noreferrer" title="Open in Notion" aria-label="Open in Notion" className="chunky-sm pressable grid size-10 place-items-center bg-lavender"><ExternalLink className="size-4" /></a>
          <button type="button" title="Move to Notion trash" aria-label="Move to Notion trash" disabled={deleting} onClick={() => void remove()} className="chunky-sm pressable grid size-10 place-items-center bg-pink disabled:opacity-50"><Trash2 className="size-4" /></button>
        </div>
      </div>

      {conflict && (
        <Dialog open onOpenChange={() => undefined}>
          <DialogContent className="chunky bg-folder font-sans text-lg [&>button]:hidden">
            <DialogHeader>
              <DialogTitle className="font-heading text-2xl">Notion changed too</DialogTitle>
              <DialogDescription className="text-base">Someone edited this page in Notion after you opened it. Choose which version to keep.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <ChunkyButton color="card" onClick={() => void onRefresh()}>Load Notion version</ChunkyButton>
              <ChunkyButton color="pink" onClick={() => { setConflict(false); void save(true); }}>Keep my version</ChunkyButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {(message || needsReload) && (
        <div role="alert" className="chunky-sm mb-4 flex flex-wrap items-center justify-between gap-3 bg-pink/60 p-3">
          <p>{message || "Reload this page before continuing."}</p>
          {needsReload && <ChunkyButton color="card" onClick={() => void onRefresh()}><RefreshCw className="size-4" /> Reload</ChunkyButton>}
        </div>
      )}

      <article className="chunky overflow-hidden bg-paper">
        <div className="border-b-[3px] border-foreground bg-lavender/60 px-4 py-3 sm:px-7">
          <label>
            <span className="sr-only">Note title</span>
            <textarea
              ref={(el) => { if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }}
              value={title}
              onChange={(e) => changeTitle(e.target.value)}
              placeholder="Untitled note"
              maxLength={200}
              rows={1}
              className="w-full resize-none overflow-hidden bg-transparent font-heading text-3xl font-bold leading-tight outline-none placeholder:text-muted-foreground sm:text-4xl"
            />
          </label>
          <p className="mt-2 text-sm text-muted-foreground">Edited {new Date(initial.page.edited).toLocaleString()}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b-2 border-dashed border-foreground/30 bg-card px-3 py-2" aria-label="Text formatting">
          <FormatButton label="Bold" Icon={Bold} disabled={!selection || selection.from === selection.to} onClick={() => applyMark("b")} />
          <FormatButton label="Italic" Icon={Italic} disabled={!selection || selection.from === selection.to} onClick={() => applyMark("i")} />
          <FormatButton label="Underline" Icon={Underline} disabled={!selection || selection.from === selection.to} onClick={() => applyMark("u")} />
          <FormatButton label="Strikethrough" Icon={Strikethrough} disabled={!selection || selection.from === selection.to} onClick={() => applyMark("s")} />
          <FormatButton label="Code" Icon={Code} disabled={!selection || selection.from === selection.to} onClick={() => applyMark("c")} />
          <FormatButton label="Highlight" Icon={Highlighter} disabled={!selection || selection.from === selection.to} onClick={() => applyMark("h")} />
          <FormatButton label="Add link" Icon={Link2} disabled={!selection || selection.from === selection.to} onClick={applyLink} />
          <span className="ml-auto hidden text-sm text-muted-foreground sm:inline">Select text to decorate it</span>
        </div>

        <div className="lined-paper min-h-96 px-3 py-5 sm:px-7">
          <div className="grid gap-1">
            {rows.map((row, index) => (
              <BlockRow
                key={row.key}
                row={row}
                index={index}
                rows={rows}
                disabled={needsReload}
                inputRefs={inputRefs}
                onSelection={setSelection}
                onChange={changeRows}
                newKey={newKey}
                caretRef={caretRef}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={needsReload}
            onClick={() => {
              const row = blankRow();
              changeRows([...rowsRef.current, row]);
              caretRef.current = { key: row.key, offset: 0 };
            }}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-muted-foreground hover:bg-lavender/40 hover:text-foreground"
          >
            <Plus aria-hidden className="size-4" strokeWidth={2.5} /> Add a block
          </button>
        </div>
      </article>
      <p className="mt-3 text-center text-sm text-muted-foreground">Enter makes a new block · Shift+Enter stays on the same block · Tab indents</p>
    </div>
  );
}

function FormatButton({ label, Icon, disabled, onClick }: { label: string; Icon: typeof Bold; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-lg border-2 border-transparent hover:border-foreground hover:bg-butter disabled:opacity-30"
    >
      <Icon aria-hidden className="size-4" strokeWidth={2.5} />
    </button>
  );
}

const BLOCK_LABELS: Record<EditableType, string> = {
  paragraph: "Text",
  heading_1: "Heading 1",
  heading_2: "Heading 2",
  heading_3: "Heading 3",
  heading_4: "Heading 4",
  bulleted_list_item: "Bullet list",
  numbered_list_item: "Numbered list",
  to_do: "To-do",
  quote: "Quote",
  callout: "Callout",
  toggle: "Toggle",
  code: "Code",
  divider: "Divider",
};

function BlockRow({
  row,
  index,
  rows,
  disabled,
  inputRefs,
  onSelection,
  onChange,
  newKey,
  caretRef,
}: {
  row: Row;
  index: number;
  rows: Row[];
  disabled: boolean;
  inputRefs: React.MutableRefObject<Map<string, HTMLTextAreaElement>>;
  onSelection: (selection: { key: string; from: number; to: number } | null) => void;
  onChange: (next: Row[] | ((current: Row[]) => Row[])) => void;
  newKey: () => string;
  caretRef: React.MutableRefObject<CaretRequest | null>;
}) {
  const numbers = listNumbers(rows);
  const value = spanText(row.spans);
  const isList = row.type === "bulleted_list_item" || row.type === "numbered_list_item" || row.type === "to_do";

  if (row.fixed) return <FixedBlock row={row} />;

  if (row.locked) {
    return (
      <div className="rounded-lg bg-muted/60 px-3 py-2" style={{ marginLeft: `${row.depth * 20}px` }} title="This has Notion-only formatting, so it is read-only here">
        <SpanView spans={row.spans} />
        <span className="text-xs text-muted-foreground">Notion formatting · read only</span>
      </div>
    );
  }

  const updateText = (nextValue: string) => {
    let prefix = 0;
    while (prefix < value.length && prefix < nextValue.length && value[prefix] === nextValue[prefix]) prefix++;
    let suffix = 0;
    while (suffix < value.length - prefix && suffix < nextValue.length - prefix && value[value.length - 1 - suffix] === nextValue[nextValue.length - 1 - suffix]) suffix++;
    const inserted = nextValue.slice(prefix, nextValue.length - suffix);
    const style = sliceSpans(row.spans, Math.max(0, prefix - 1), prefix)[0] ?? sliceSpans(row.spans, prefix, prefix + 1)[0];
    const middle = inserted ? [{ ...(style ?? {}), text: inserted }] : [];
    onChange(rows.map((r, i) => i === index ? { ...r, spans: normalizeSpans([...sliceSpans(r.spans, 0, prefix), ...middle, ...sliceSpans(r.spans, r.spans.length ? value.length - suffix : 0)]) } : r));
  };

  const keyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const result = splitRow(rows, index, target.selectionStart, newKey());
      if (result) {
        caretRef.current = result.caret;
        onChange(result.rows);
      }
    } else if (e.key === "Backspace" && target.selectionStart === 0 && target.selectionEnd === 0) {
      const result = backspaceRow(rows, index);
      if (result) {
        e.preventDefault();
        caretRef.current = result.caret;
        onChange(result.rows);
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const next = e.shiftKey ? outdentRow(rows, index) : indentRow(rows, index);
      if (next) onChange(next);
    }
  };

  return (
    <div className={cn("group relative rounded-lg", row.type === "callout" && "bg-butter/60 p-2", row.type === "quote" && "border-l-4 border-lavender pl-3")} style={{ marginLeft: `${row.depth * 20}px` }}>
      <div className="flex min-w-0 items-start gap-2">
        <span className={cn("flex w-7 shrink-0 items-center justify-center pt-2", !isList && "invisible group-hover:visible group-focus-within:visible")}>
          {row.type === "to_do" ? (
            <button
              type="button"
              aria-label={row.checked ? "Mark as not done" : "Mark as done"}
              onClick={() => onChange(rows.map((r, i) => i === index ? { ...r, checked: !r.checked } : r))}
              className="grid size-5 place-items-center rounded-md border-2 border-foreground bg-card"
            >{row.checked && <Check className="size-3.5" strokeWidth={4} />}</button>
          ) : row.type === "bulleted_list_item" ? <span aria-hidden className="size-2 rounded-full bg-foreground" />
            : row.type === "numbered_list_item" ? <span className="text-lg">{numbers.get(index)}.</span>
              : row.type === "callout" ? <span aria-hidden>{row.icon || "💡"}</span>
                : <ChevronDown aria-hidden className="size-3 text-muted-foreground" />}
        </span>

        {row.type === "divider" ? <hr className="my-5 flex-1 border-t-[3px] border-foreground/40" /> : (
          <textarea
            ref={(el) => {
              if (el) {
                inputRefs.current.set(row.key, el);
                el.style.height = "auto";
                el.style.height = `${Math.max(36, el.scrollHeight)}px`;
              } else inputRefs.current.delete(row.key);
            }}
            aria-label={`${BLOCK_LABELS[row.type as EditableType] || "Text"} block ${index + 1}`}
            value={value}
            disabled={disabled}
            onChange={(e) => updateText(e.target.value)}
            onKeyDown={keyDown}
            onFocus={(e) => onSelection({ key: row.key, from: e.target.selectionStart, to: e.target.selectionEnd })}
            onSelect={(e) => onSelection({ key: row.key, from: e.currentTarget.selectionStart, to: e.currentTarget.selectionEnd })}
            onBlur={() => onSelection(null)}
            rows={1}
            placeholder={row.type === "to_do" ? "Something to do..." : row.type.startsWith("heading") ? "A lovely heading" : "Write here..."}
            className={cn(
              "min-h-9 min-w-0 flex-1 resize-none overflow-hidden rounded-md bg-transparent px-1 py-1 text-[1.35rem] leading-8 outline-none placeholder:text-muted-foreground/60 focus:bg-card/60",
              row.type === "heading_1" && "font-heading text-3xl font-bold leading-10",
              row.type === "heading_2" && "font-heading text-2xl font-bold leading-9",
              (row.type === "heading_3" || row.type === "heading_4") && "font-heading text-xl font-bold leading-8",
              row.type === "code" && "bg-muted font-mono text-lg",
              row.type === "to_do" && row.checked && "line-through opacity-60",
            )}
          />
        )}

        <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {isEditableType(row.type) && (
            <select
              aria-label={`Block type for row ${index + 1}`}
              value={row.type}
              disabled={disabled}
              onChange={(e) => onChange(setRowType(rows, index, e.target.value as EditableType))}
              className="h-8 w-8 rounded-lg border-2 border-foreground bg-card text-xs sm:w-24 sm:px-1"
              title="Block type"
            >
              {Object.entries(BLOCK_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
            </select>
          )}
          <button
            type="button"
            aria-label={`Add block after row ${index + 1}`}
            title="Add block below"
            disabled={disabled}
            onClick={() => {
              const fresh: Row = { key: newKey(), type: "paragraph", spans: [], depth: row.depth };
              const at = subtreeEnd(rows, index);
              caretRef.current = { key: fresh.key, offset: 0 };
              onChange(normalizeRows([...rows.slice(0, at), fresh, ...rows.slice(at)]));
            }}
            className="grid size-8 place-items-center rounded-lg hover:bg-mint"
          ><ListPlus className="size-4" /></button>
          <button
            type="button"
            aria-label={`Delete block row ${index + 1}`}
            title="Delete block"
            disabled={disabled}
            onClick={() => onChange(normalizeRows([...rows.slice(0, index), ...rows.slice(subtreeEnd(rows, index))]))}
            className="grid size-8 place-items-center rounded-lg hover:bg-pink"
          ><Trash2 className="size-4" /></button>
        </div>
      </div>
    </div>
  );
}

function FixedBlock({ row }: { row: Row }) {
  const view = row.view;
  return (
    <div className="my-2 rounded-xl border-2 border-foreground/30 bg-card p-3" style={{ marginLeft: `${row.depth * 20}px` }}>
      {view?.kind === "image" && view.url ? (
        <figure><img src={view.url} alt={view.caption || "Notion note attachment"} className="max-h-[32rem] w-full rounded-lg object-contain" />{view.caption && <figcaption className="mt-2 text-center text-sm text-muted-foreground">{view.caption}</figcaption>}</figure>
      ) : view?.kind === "page" ? <p className="flex items-center gap-2"><ExternalLink className="size-4" /> {view.title || "Nested Notion page"}</p>
        : view?.kind === "table" ? (
          <div className="overflow-x-auto"><table className="w-full border-collapse text-left">{view.rows.map((cells, i) => <tr key={i}>{cells.map((cell, j) => i === 0 && view.header ? <th key={j} className="border-2 bg-lavender p-2">{cell}</th> : <td key={j} className="border-2 p-2">{cell}</td>)}</tr>)}</table></div>
        ) : <p className="text-muted-foreground">{view?.kind === "other" ? view.label : "Notion block"} <span className="text-xs">· edit in Notion</span></p>}
    </div>
  );
}

function SpanView({ spans }: { spans: Span[] }) {
  return <>{spans.map((span, i) => {
    const content = <span key={i} className={cn(span.b && "font-bold", span.i && "italic", span.u && "underline", span.s && "line-through", span.c && "bg-muted font-mono", span.h && "bg-butter")}>{span.text}</span>;
    return span.href ? <a key={i} href={span.href} target="_blank" rel="noreferrer" className="underline">{content}</a> : content;
  })}</>;
}
