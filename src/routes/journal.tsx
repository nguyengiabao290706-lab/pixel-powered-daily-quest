import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Eye, Heart, Mail, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ChunkyButton, Loading, PageTitle } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import { isSealed, keyToDate, sortJournal, type JournalEntry, type JournalKind } from "@/lib/quest";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/journal")({
  validateSearch: (search: Record<string, unknown>): { e?: string; new?: JournalKind } => {
    const e = typeof search["e"] === "string" ? search["e"] : undefined;
    const n = search["new"] === "daily" || search["new"] === "future" ? search["new"] : undefined;
    return { ...(e ? { e } : {}), ...(n ? { new: n } : {}) };
  },
  head: () => ({
    meta: [
      { title: "Journal | Daily Quest" },
      { name: "description", content: "Daily notes about wins and feelings, and letters to your future self." },
      { property: "og:title", content: "Journal | Daily Quest" },
      { property: "og:description", content: "Daily notes about wins and feelings, and letters to your future self." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Journal,
});

const KIND_VIEW: Record<JournalKind, { label: string; bg: string; Icon: typeof Heart }> = {
  daily: { label: "Daily note", bg: "bg-pink", Icon: Heart },
  future: { label: "Letter to future me", bg: "bg-lavender", Icon: Send },
};

function prettyDate(key: string): string {
  return keyToDate(key).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Journal() {
  const { state, loaded, today } = useQuest();
  const { e, new: newKind } = Route.useSearch();
  const navigate = useNavigate();
  if (!loaded) return <Loading />;

  if (newKind) return <Letter key={`new-${newKind}`} kind={newKind} />;
  const entry = e ? state.journal.find((x) => x.id === e) : undefined;
  if (entry) return <Letter key={entry.id} entry={entry} kind={entry.kind} />;

  const entries = sortJournal(state.journal);
  return (
    <>
      <PageTitle title="Journal" sub="Little notes on wins and feelings, and letters for later." />
      <div className="mb-6 flex flex-wrap gap-3">
        <ChunkyButton color="pink" onClick={() => void navigate({ to: "/journal", search: { new: "daily" } })}>
          <Plus aria-hidden className="size-4" strokeWidth={3} /> Daily note
        </ChunkyButton>
        <ChunkyButton color="lavender" onClick={() => void navigate({ to: "/journal", search: { new: "future" } })}>
          <Plus aria-hidden className="size-4" strokeWidth={3} /> Letter to future me
        </ChunkyButton>
      </div>
      {entries.length === 0 ? (
        <div className="chunky bg-card p-8 text-center">
          <span className="chunky gloss bob mx-auto grid size-20 place-items-center bg-pink">
            <Mail aria-hidden className="size-9" strokeWidth={2.5} />
          </span>
          <p className="mt-5 font-display text-xs leading-relaxed">Your mailbox is empty</p>
          <p className="mx-auto mt-2 max-w-sm text-muted-foreground">
            Write a tiny note about today, or seal a letter for future you.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3">
          {entries.map((x) => (
            <li key={x.id}>
              <Envelope entry={x} sealed={isSealed(x, today)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Envelope({ entry, sealed }: { entry: JournalEntry; sealed: boolean }) {
  const view = KIND_VIEW[entry.kind];
  const navigate = useNavigate();
  const open = () => void navigate({ to: "/journal", search: { e: entry.id } });
  return (
    <div className="relative">
      <button
        type="button"
        onClick={sealed ? undefined : open}
        aria-disabled={sealed}
        aria-label={`${view.label}: ${entry.title || "Untitled"}${sealed ? " (sealed)" : ""}`}
        className={cn(
          "chunky pressable gloss relative block aspect-[4/3] w-full overflow-hidden text-left",
          view.bg,
          sealed && "cursor-default",
        )}
      >
        {/* flap */}
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-[55%] border-b-[3px] border-foreground/70 bg-white/35"
          style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)" }}
        />
        <span aria-hidden className="absolute right-2 top-2 grid size-7 place-items-center rounded-sm border-2 border-dashed border-foreground/60 bg-card">
          <view.Icon className="size-3.5" strokeWidth={3} />
        </span>
        <span className="absolute inset-x-3 bottom-3 min-w-0">
          <span className="block truncate font-display text-[10px] leading-tight">
            {entry.title || "Untitled"}
          </span>
          <span className="mt-1 block truncate text-xs text-foreground/70">
            {sealed && entry.openOn ? `Opens ${prettyDate(entry.openOn)}` : prettyDate(entry.created)}
          </span>
        </span>
        {sealed && (
          <span
            aria-hidden
            className="absolute left-1/2 top-[55%] grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-foreground bg-seal font-display text-[10px] text-card shadow-(--shadow-chunky-sm)"
          >
            ✦
          </span>
        )}
      </button>
      {sealed && (
        <button
          type="button"
          onClick={open}
          className="chunky-sm pressable absolute -bottom-3 right-2 inline-flex items-center gap-1 bg-butter px-2 py-1 font-display text-[8px] uppercase"
        >
          <Eye aria-hidden className="size-3" strokeWidth={3} /> Peek anyway
        </button>
      )}
    </div>
  );
}

function Letter({ entry, kind }: { entry?: JournalEntry; kind: JournalKind }) {
  const { saveEntry, removeEntry, today } = useQuest();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(!entry);
  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [openOn, setOpenOn] = useState(entry?.openOn ?? "");
  const view = KIND_VIEW[kind];
  const back = () => void navigate({ to: "/journal", search: {} });

  const save = () => {
    if (!title.trim() && !body.trim()) {
      toast("Write a little something first!");
      return;
    }
    const id = saveEntry(
      { kind, title: title.trim(), body, ...(kind === "future" && openOn ? { openOn } : {}) },
      entry?.id,
    );
    toast(kind === "future" && openOn > today ? "Letter sealed! See you later." : "Saved to your journal!");
    if (entry) setEditing(false);
    else void navigate({ to: "/journal", search: { e: id }, replace: true });
  };

  const remove = () => {
    if (!entry || !window.confirm("Throw this letter away? This can't be undone.")) return;
    removeEntry(entry.id);
    toast("Letter deleted");
    back();
  };

  return (
    <div className="pop-in">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ChunkyButton color="card" onClick={entry && editing ? () => setEditing(false) : back}>
          <ArrowLeft aria-hidden className="size-4" strokeWidth={3} /> {entry && editing ? "Cancel" : "Mailbox"}
        </ChunkyButton>
        <span className={cn("chunky-sm inline-flex items-center gap-2 px-3 py-2 font-display text-[9px] uppercase", view.bg)}>
          <view.Icon aria-hidden className="size-3.5" strokeWidth={3} /> {view.label}
        </span>
      </div>

      <article className="chunky lined-paper relative bg-paper px-5 pb-8 pt-6 sm:px-10">
        <span aria-hidden className="absolute bottom-0 left-8 top-0 w-[2px] bg-pink/80 sm:left-6" />
        <p className="text-right text-xs text-muted-foreground">
          {entry ? prettyDate(entry.created) : prettyDate(today)}
        </p>

        {editing ? (
          <div className="mt-2 space-y-4 pl-6 sm:pl-2">
            <label className="block">
              <span className="sr-only">Title</span>
              <input
                value={title}
                onChange={(ev) => setTitle(ev.target.value)}
                placeholder={kind === "daily" ? "Today's little win..." : "Dear future me,"}
                maxLength={80}
                className="w-full border-b-[3px] border-dashed border-foreground/40 bg-transparent py-1 font-display text-xs outline-hidden focus:border-foreground sm:text-sm"
              />
            </label>
            <label className="block">
              <span className="sr-only">Letter</span>
              <textarea
                value={body}
                onChange={(ev) => setBody(ev.target.value)}
                rows={10}
                placeholder={kind === "daily" ? "What went well? How are you feeling?" : "What do you hope for? What should future you remember?"}
                className="w-full resize-y bg-transparent text-base leading-8 outline-hidden"
              />
            </label>
            {kind === "future" && (
              <label className="chunky-sm inline-flex flex-wrap items-center gap-2 bg-lavender px-3 py-2">
                <span className="font-display text-[9px] uppercase">Open on (optional)</span>
                <input
                  type="date"
                  value={openOn}
                  min={today}
                  onChange={(ev) => setOpenOn(ev.target.value)}
                  className="rounded-sm border-2 border-foreground bg-card px-2 py-1 text-sm"
                />
                {openOn && (
                  <button type="button" onClick={() => setOpenOn("")} className="text-xs underline">
                    clear
                  </button>
                )}
              </label>
            )}
            <div className="flex justify-end">
              <ChunkyButton color="mint" onClick={save}>
                <Send aria-hidden className="size-4" strokeWidth={3} /> {kind === "future" && openOn ? "Seal it" : "Save"}
              </ChunkyButton>
            </div>
          </div>
        ) : (
          entry && (
            <div className="mt-2 pl-6 sm:pl-2">
              <h2 className="font-display text-xs leading-8 sm:text-sm">{entry.title || "Untitled"}</h2>
              {entry.openOn && (
                <p className="text-xs text-muted-foreground">
                  {isSealed(entry, today) ? "Peeking early! Meant for " : "Opened on "}
                  {prettyDate(entry.openOn)}
                </p>
              )}
              <p className="mt-2 whitespace-pre-wrap break-words text-base leading-8">{entry.body}</p>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <ChunkyButton color="butter" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden className="size-4" strokeWidth={3} /> Edit
                </ChunkyButton>
                <ChunkyButton color="pink" onClick={remove}>
                  <Trash2 aria-hidden className="size-4" strokeWidth={3} /> Delete
                </ChunkyButton>
              </div>
            </div>
          )
        )}
      </article>
    </div>
  );
}
