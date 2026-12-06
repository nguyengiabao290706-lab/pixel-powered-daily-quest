import { ArrowRight, Check, Gift, Lock, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { ChunkyButton, Panel } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import { dayProgress, type BlockType, type DayLog, type TimeBlock, type Todo } from "@/lib/quest";
import { cn } from "@/lib/utils";

export function TodoPanel({ day, log, disabled }: { day: string; log: DayLog; disabled: boolean }) {
  const { addTodo } = useQuest();
  const [text, setText] = useState("");
  const todos = log.todos ?? [];
  return (
    <Panel title="Today's to-do list" color="pink" aside={<span>3 XP each</span>} className="lg:self-start">
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          addTodo(day, text);
          setText("");
        }}
      >
        <label className="min-w-0">
          <span className="sr-only">New to-do</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a little task..."
            maxLength={120}
            className="h-11 w-full rounded-xl border-[3px] border-foreground bg-card px-3 outline-hidden focus:bg-butter/30"
          />
        </label>
        <ChunkyButton type="submit" color="mint" aria-label="Add to-do">
          <Plus aria-hidden className="size-4" strokeWidth={3} /> Add
        </ChunkyButton>
      </form>
      {todos.length === 0 ? (
        <p className="mt-3 text-muted-foreground">Nothing here yet. Small tasks make big days!</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {todos.map((t) => (
            <TodoRow key={t.id} day={day} todo={t} disabled={disabled} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TodoRow({ day, todo, disabled }: { day: string; todo: Todo; disabled: boolean }) {
  const { toggleTodo, editTodo, deleteTodo, moveTodo } = useQuest();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(todo.text);
  const icon = "chunky-sm pressable grid size-10 shrink-0 place-items-center disabled:opacity-60";
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border-[3px] border-dashed border-foreground/25 bg-card p-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={todo.done}
        aria-label={`Mark "${todo.text}" ${todo.done ? "not done" : "done"}`}
        disabled={disabled}
        onClick={() => toggleTodo(day, todo.id)}
        className={cn(icon, "gloss size-11", todo.done ? "bg-mint" : "bg-card")}
      >
        {todo.done ? <Check aria-hidden className="pop-in size-6" strokeWidth={4} /> : null}
      </button>
      {editing ? (
        <form
          className="min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            editTodo(day, todo.id, text);
            setEditing(false);
          }}
        >
          <input
            autoFocus
            aria-label="Edit to-do"
            value={text}
            maxLength={120}
            onChange={(e) => setText(e.target.value)}
            className="h-10 w-full rounded-lg border-[3px] border-foreground bg-butter/30 px-2 outline-hidden"
          />
        </form>
      ) : (
        <div className="min-w-0">
          <p className={cn("break-words leading-tight", todo.done && "text-muted-foreground line-through")}>{todo.text}</p>
          {todo.carried ? (
            <span className="mt-1 inline-block -rotate-2 rounded-md border-2 border-foreground bg-butter px-1.5 py-0.5 font-display text-[7px] uppercase leading-none">
              carried over
            </span>
          ) : null}
        </div>
      )}
      <div className="flex shrink-0 gap-1.5">
        {editing ? (
          <>
            <button type="button" aria-label="Save to-do" className={cn(icon, "bg-mint")} onClick={() => { editTodo(day, todo.id, text); setEditing(false); }}>
              <Check aria-hidden className="size-4" strokeWidth={3} />
            </button>
            <button type="button" aria-label="Cancel edit" className={cn(icon, "bg-card")} onClick={() => { setText(todo.text); setEditing(false); }}>
              <X aria-hidden className="size-4" strokeWidth={3} />
            </button>
          </>
        ) : (
          <>
            <button type="button" aria-label="Edit to-do" title="Edit" className={cn(icon, "bg-butter")} onClick={() => setEditing(true)}>
              <Pencil aria-hidden className="size-4" strokeWidth={3} />
            </button>
            {!todo.done ? (
              <button type="button" aria-label="Move to tomorrow" title="Move to tomorrow" className={cn(icon, "bg-lavender")} onClick={() => moveTodo(day, todo.id)}>
                <ArrowRight aria-hidden className="size-4" strokeWidth={3} />
              </button>
            ) : null}
            <button type="button" aria-label="Delete to-do" title="Delete" className={cn(icon, "bg-pink")} onClick={() => deleteTodo(day, todo.id)}>
              <Trash2 aria-hidden className="size-4" strokeWidth={3} />
            </button>
          </>
        )}
      </div>
    </li>
  );
}

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  cx: `${((i * 53) % 80) - 40}px`,
  cd: `${(i % 6) * 0.08}s`,
  bg: ["bg-pink", "bg-mint", "bg-butter", "bg-lavender"][i % 4] ?? "bg-pink",
}));

export function RewardPanel({ day, log, blocks, disabled }: { day: string; log: DayLog; blocks: TimeBlock[]; disabled: boolean }) {
  const { setReward, claimReward } = useQuest();
  const progress = dayProgress(log, blocks);
  const [draft, setDraft] = useState(log.reward ?? "");
  // Confetti only plays when the chest opens while you watch, not on every visit.
  const wasComplete = useRef(progress.complete);
  const [party, setParty] = useState(0);
  useEffect(() => {
    if (progress.complete && !wasComplete.current) setParty((n) => n + 1);
    wasComplete.current = progress.complete;
  }, [progress.complete]);

  return (
    <Panel title="Today's reward" color="butter" aside={<span>+20 XP · gold star</span>} className="lg:col-span-2">
      <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
        <div className="relative mx-auto">
          {party > 0 ? (
            <span key={party} aria-hidden className="pointer-events-none absolute inset-x-[-40px] top-[-30px] h-0">
              {CONFETTI.map((c, i) => (
                <span
                  key={i}
                  className={cn("confetti absolute size-3 border-2 border-foreground", c.bg)}
                  style={{ left: c.left, "--cx": c.cx, "--cd": c.cd } as CSSProperties}
                />
              ))}
            </span>
          ) : null}
          <div
            className={cn(
              "chunky gloss grid size-28 place-items-center",
              progress.complete ? "bob bg-butter" : "bg-cocoa",
            )}
          >
            {progress.complete ? (
              <Gift aria-hidden className="pop-in size-14" strokeWidth={2.5} />
            ) : (
              <span className="grid place-items-center">
                <Lock aria-hidden className="size-12" strokeWidth={2.5} />
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <label className="block">
            <span className="mb-1 block">If I finish everything today, I will reward myself with...</span>
            <input
              value={draft}
              disabled={disabled}
              maxLength={120}
              placeholder="bubble tea, an episode of my show..."
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => setReward(day, draft.trim())}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="h-11 w-full rounded-xl border-[3px] border-foreground bg-card px-3 outline-hidden focus:bg-butter/30 disabled:opacity-60"
            />
          </label>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-5 min-w-0 flex-1 overflow-hidden rounded-full border-[3px] border-foreground bg-card">
              <div
                className="h-full bg-mint transition-[width]"
                style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
              />
            </div>
            <span className="shrink-0 font-display text-[10px]">
              {progress.done} / {progress.total} done
            </span>
          </div>

          {progress.complete ? (
            <div role="status" className="pop-in mt-3 rounded-xl border-[3px] border-foreground bg-mint/60 px-3 py-2">
              <p className="flex items-center gap-2 font-display text-[11px]">
                <Sparkles aria-hidden className="size-4" strokeWidth={3} /> Reward unlocked!
              </p>
              {log.reward ? <p className="mt-1 text-lg">{log.reward}</p> : <p className="mt-1 text-muted-foreground">You did it all. Treat yourself to something nice!</p>}
              <div className="mt-2">
                {log.claimed ? (
                  <span className="inline-flex items-center gap-1 font-display text-[10px] uppercase">
                    <Check aria-hidden className="size-4" strokeWidth={3} /> Claimed
                  </span>
                ) : (
                  <ChunkyButton color="pink" onClick={() => claimReward(day)}>
                    <Gift aria-hidden className="size-4" strokeWidth={3} /> Claim it
                  </ChunkyButton>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-muted-foreground">
              Locked. Get every block to at least partial, every habit ticked, and check off every to-do.
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}

export function BlockTitle({ id, title }: { id: string; title: string }) {
  const { renameBlock } = useQuest();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(title);
  if (editing)
    return (
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          renameBlock(id, text);
          setEditing(false);
        }}
      >
        <input
          autoFocus
          aria-label="Block title"
          value={text}
          maxLength={80}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setText(title);
              setEditing(false);
            }
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border-[3px] border-foreground bg-butter/30 px-2 outline-hidden"
        />
        <button type="submit" aria-label="Save title" className="chunky-sm pressable grid size-9 shrink-0 place-items-center bg-mint">
          <Check aria-hidden className="size-4" strokeWidth={3} />
        </button>
      </form>
    );
  return (
    <p className="leading-tight break-words">
      {title}{" "}
      <button
        type="button"
        aria-label={`Edit title: ${title}`}
        onClick={() => {
          setText(title);
          setEditing(true);
        }}
        className="inline-grid size-6 place-items-center rounded-md align-middle text-muted-foreground hover:bg-butter hover:text-foreground"
      >
        <Pencil aria-hidden className="size-3.5" strokeWidth={3} />
      </button>
    </p>
  );
}

const ADD_TYPES: { type: BlockType; label: string }[] = [
  { type: "study", label: "Study" },
  { type: "project", label: "Project" },
  { type: "rest", label: "Rest" },
  { type: "class", label: "Class" },
  { type: "random", label: "Random" },
];

const field = "h-11 w-full min-w-0 rounded-xl border-[3px] border-foreground bg-card px-2 outline-hidden focus:bg-butter/30";

/** Adds an activity to this day's timeline by hand. The schedule file stays untouched. */
export function AddActivity({ day }: { day: string }) {
  const { addActivity } = useQuest();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [type, setType] = useState<BlockType>("study");
  const bad = !!end && !!start && end <= start;
  if (!open)
    return (
      <ChunkyButton color="butter" className="mt-3 w-full" onClick={() => setOpen(true)}>
        <Plus aria-hidden className="size-4" strokeWidth={3} /> Add activity
      </ChunkyButton>
    );
  return (
    <form
      className="mt-3 grid gap-2 rounded-2xl border-[3px] border-foreground bg-butter/30 p-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!title.trim() || !start || bad) return;
        addActivity(day, { title, start, end, type });
        setTitle("");
        setStart("");
        setEnd("");
        setOpen(false);
      }}
    >
      <label className="grid gap-1">
        <span>What are you doing?</span>
        <input autoFocus required value={title} maxLength={80} onChange={(ev) => setTitle(ev.target.value)} placeholder="e.g. Gym, extra reading..." className={field} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="grid min-w-0 gap-1">
          <span>Start</span>
          <input type="time" required value={start} onChange={(ev) => setStart(ev.target.value)} className={field} />
        </label>
        <label className="grid min-w-0 gap-1">
          <span>End</span>
          <input type="time" value={end} onChange={(ev) => setEnd(ev.target.value)} className={field} />
        </label>
        <label className="grid min-w-0 gap-1">
          <span>Type</span>
          <select value={type} onChange={(ev) => setType(ev.target.value as BlockType)} className={field}>
            {ADD_TYPES.map((t) => (
              <option key={t.type} value={t.type}>{t.label}</option>
            ))}
          </select>
        </label>
      </div>
      {bad ? <p role="alert">End time needs to be after the start.</p> : null}
      <div className="flex gap-2">
        <ChunkyButton type="submit" color="mint" className="flex-1">
          <Check aria-hidden className="size-4" strokeWidth={3} /> Add it
        </ChunkyButton>
        <ChunkyButton color="card" onClick={() => setOpen(false)}>
          <X aria-hidden className="size-4" strokeWidth={3} /> Cancel
        </ChunkyButton>
      </div>
    </form>
  );
}
