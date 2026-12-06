import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, ChevronDown, ChevronRight, FilePlus2, FileText, Search } from "lucide-react";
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
import { createNote } from "@/lib/notion.functions";
import { buildShelf, type PageInfo } from "@/lib/notebook";
import { cn } from "@/lib/utils";

const DEFAULT_PARENT = "daily quest notebook";

interface ShelfProps {
  pages: PageInfo[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onCreated: (id: string) => void;
}

export function NotebookShelf({ pages, selectedId, onSelect, onCreated }: ShelfProps) {
  const [query, setQuery] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const shelf = useMemo(() => buildShelf(pages), [pages]);
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? pages.filter((p) => p.title.toLocaleLowerCase().includes(q)) : pages;
  }, [pages, query]);

  return (
    <aside className="min-w-0" aria-label="Notion notebooks and pages">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-heading text-xl font-bold">
          <BookOpen aria-hidden className="size-5" strokeWidth={2.5} /> My shelf
        </h2>
        <span className="chunky-sm bg-butter px-2 py-1 font-display text-[8px]">{pages.length} pages</span>
      </div>
      <ChunkyButton color="pink" className="mb-4 w-full" onClick={() => setNewOpen(true)} disabled={pages.length === 0}>
        <FilePlus2 aria-hidden className="size-4" strokeWidth={3} /> New note
      </ChunkyButton>
      <label className="relative mb-4 block">
        <span className="sr-only">Search notes</span>
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a note..."
          className="w-full rounded-xl border-2 border-foreground bg-card py-2 pl-9 pr-3 text-lg outline-none placeholder:text-muted-foreground focus:ring-3 focus:ring-lavender"
        />
      </label>

      {pages.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-foreground/50 p-4 text-center text-muted-foreground">
          <p>No shared Notion pages yet.</p>
          <p className="mt-2 text-base">Share a page with the Notion connection, then sync this shelf.</p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="p-4 text-center text-muted-foreground">No notes match “{query}”.</p>
      ) : query.trim() ? (
        <ul className="grid gap-2">
          {filtered.map((page) => (
            <PageButton key={page.id} page={page} selected={page.id === selectedId} onSelect={onSelect} />
          ))}
        </ul>
      ) : (
        <ul className="grid gap-2">
          {shelf.roots.map((page) => (
            <TreePage
              key={page.id}
              page={page}
              childrenOf={shelf.childrenOf}
              selectedId={selectedId}
              onSelect={onSelect}
              depth={0}
            />
          ))}
        </ul>
      )}

      <NewNoteDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        pages={pages}
        roots={shelf.roots}
        onCreated={(id) => {
          setNewOpen(false);
          onCreated(id);
        }}
      />
    </aside>
  );
}

function PageButton({ page, selected, onSelect, depth = 0 }: { page: PageInfo; selected: boolean; onSelect: (id: string) => void; depth?: number }) {
  return (
    <button
      type="button"
      aria-current={selected ? "page" : undefined}
      onClick={() => onSelect(page.id)}
      className={cn(
        "group flex w-full min-w-0 items-center gap-2 rounded-xl border-2 px-2.5 py-2 text-left transition",
        selected ? "border-foreground bg-lavender shadow-(--shadow-chunky-sm)" : "border-transparent hover:border-foreground/40 hover:bg-card",
      )}
      style={{ paddingLeft: `${10 + depth * 16}px` }}
    >
      <span aria-hidden className="shrink-0 text-lg">{page.icon || <FileText className="size-4" strokeWidth={2.5} />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg leading-tight">{page.title || "Untitled note"}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {new Date(page.edited).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
        </span>
      </span>
    </button>
  );
}

function TreePage({
  page,
  childrenOf,
  selectedId,
  onSelect,
  depth,
}: {
  page: PageInfo;
  childrenOf: Map<string, PageInfo[]>;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  depth: number;
}) {
  const [open, setOpen] = useState(true);
  const children = childrenOf.get(page.id) ?? [];
  return (
    <li>
      <div className="flex items-center gap-0.5">
        {children.length > 0 ? (
          <button
            type="button"
            className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-card"
            aria-label={`${open ? "Collapse" : "Expand"} ${page.title}`}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
        ) : <span className="w-2 shrink-0" />}
        <div className="min-w-0 flex-1">
          <PageButton page={page} selected={page.id === selectedId} onSelect={onSelect} depth={depth} />
        </div>
      </div>
      {open && children.length > 0 && (
        <ul className="mt-1 grid gap-1">
          {children.map((child) => (
            <TreePage key={child.id} page={child} childrenOf={childrenOf} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

function NewNoteDialog({ open, onOpenChange, pages, roots, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; pages: PageInfo[]; roots: PageInfo[]; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("Untitled note");
  const [parentId, setParentId] = useState("");
  const create = useServerFn(createNote);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: create,
    onSuccess: (page) => {
      void queryClient.invalidateQueries({ queryKey: ["notebook-pages"] });
      toast("New note created in Notion!");
      onCreated(page.id);
      setTitle("Untitled note");
      setParentId("");
    },
    onError: () => toast.error("The note couldn't be created. Check the parent page and try again."),
  });
  const preferred = pages.find((p) => p.title.trim().toLocaleLowerCase() === DEFAULT_PARENT);
  const chosen = parentId || preferred?.id || "";
  const parents = preferred ? [preferred, ...roots.filter((p) => p.id !== preferred.id)] : roots;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="chunky bg-folder font-sans text-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-bold">A fresh page</DialogTitle>
          <DialogDescription className="text-base">This creates a real Notion page and opens it here.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!chosen || !title.trim()) return;
            mutation.mutate({ data: { parentId: chosen, title: title.trim() } });
          }}
        >
          <label className="grid gap-1.5">
            <span className="font-display text-[9px] uppercase">Note title</span>
            <input
              autoFocus
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border-2 border-foreground bg-card px-3 py-2 outline-none focus:ring-3 focus:ring-pink"
            />
          </label>
          <label className="grid gap-1.5">
            <span className="font-display text-[9px] uppercase">Inside Notion page</span>
            <select
              required
              value={chosen}
              onChange={(e) => setParentId(e.target.value)}
              className="rounded-xl border-2 border-foreground bg-card px-3 py-2 outline-none focus:ring-3 focus:ring-pink"
            >
              <option value="" disabled>Choose a parent page</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.title || "Untitled note"}</option>)}
            </select>
          </label>
          <p className="rounded-xl bg-butter/70 p-3 text-base">
            {preferred
              ? "New notes go into Daily Quest Notebook by default. You can choose another shared page above."
              : "Tip: create and share a Notion page named “Daily Quest Notebook” to make it the default home for new notes."}
          </p>
          <DialogFooter>
            <ChunkyButton color="card" onClick={() => onOpenChange(false)}>Cancel</ChunkyButton>
            <ChunkyButton color="mint" type="submit" disabled={!chosen || !title.trim() || mutation.isPending}>
              <FilePlus2 aria-hidden className="size-4" strokeWidth={3} /> {mutation.isPending ? "Creating..." : "Create note"}
            </ChunkyButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
