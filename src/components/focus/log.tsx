import { useMemo, useState } from "react";
import { Clock3, Pencil, Plus, Trash2 } from "lucide-react";
import { PixelTomato } from "@/components/focus/pixel-tomato";
import { toast } from "sonner";

import { ChunkyButton, Panel, XpBar, type Color } from "@/components/quest/parts";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuest } from "@/hooks/use-quest";
import { focusedMinutes, type FocusSession, type FocusTag, type TimerMode } from "@/lib/focus";
import { dateKey, keyToDate, weekDays } from "@/lib/quest";
import { cn } from "@/lib/utils";

const COLORS: Color[] = ["pink", "mint", "lavender", "butter"];
const field = "h-11 w-full min-w-0 rounded-xl border-[3px] border-foreground bg-card px-3 outline-hidden focus:bg-butter/30";

export function FocusLog() {
  const { state, today, saveFocusSession, removeFocusSession } = useQuest();
  const [editing, setEditing] = useState<FocusSession | null>(null);
  const [adding, setAdding] = useState(false);
  const todaySessions = useMemo(() => state.focus.sessions
    .filter((session) => dateKey(new Date(session.startedAt)) === today)
    .sort((a, b) => b.startedAt - a.startedAt), [state.focus.sessions, today]);
  const week = weekDays(today).map((day) => ({
    day,
    minutes: focusedMinutes(state.focus.sessions.filter((session) => dateKey(new Date(session.startedAt)) === day)),
  }));
  const maxWeek = Math.max(25, ...week.map((day) => day.minutes));
  const tagStats = state.focus.tags.map((tag) => ({
    tag,
    seconds: todaySessions.filter((session) => session.tagId === tag.id).reduce((sum, session) => sum + session.seconds, 0),
  })).filter((item) => item.seconds > 0);
  const maxTag = Math.max(25, ...tagStats.map((item) => Math.floor(item.seconds / 60)));

  return (
    <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
      <Panel title="Today's focus log" color="pink" aside={<span>{focusedMinutes(todaySessions)} min</span>}>
        <ChunkyButton color="butter" className="mb-3 w-full" onClick={() => setAdding(true)}><Plus className="size-4" /> Add a session</ChunkyButton>
        {todaySessions.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-foreground/40 p-5 text-center">
            <PixelTomato aria-hidden className="mx-auto size-7" />
            <p className="mt-2 text-muted-foreground">No sessions yet. A tiny five-minute start is still a lovely start.</p>
          </div>
        ) : (
          <ul className="grid gap-2">
            {todaySessions.map((session) => {
              const tag = state.focus.tags.find((item) => item.id === session.tagId);
              return (
                <li key={session.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border-2 border-foreground/35 bg-folder p-2">
                  <span className={cn("grid size-9 place-items-center rounded-lg border-2 border-foreground", session.completed ? "bg-blush" : "bg-lavender")}>
                    <PixelTomato aria-hidden className="size-5" strokeWidth={2.5} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-display text-[9px]">{tag?.name ?? "Past tag"}</p>
                    <p className="text-base text-muted-foreground">
                      {new Date(session.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {Math.floor(session.seconds / 60)} min
                      {session.target ? ` · ${session.target.title}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" aria-label="Edit focus session" onClick={() => setEditing(session)} className="grid size-9 place-items-center rounded-lg border-2 border-foreground bg-butter"><Pencil className="size-4" /></button>
                    <button type="button" aria-label="Delete focus session" onClick={() => { if (window.confirm("Delete this focus session? Its Focus XP will be removed too.")) { removeFocusSession(session.id); toast("Session removed"); } }} className="grid size-9 place-items-center rounded-lg border-2 border-foreground bg-pink"><Trash2 className="size-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="grid gap-5">
        <Panel title="Today by tag" color="mint">
          {tagStats.length === 0 ? <p className="text-muted-foreground">Your tag colors will bloom here after your first session.</p> : (
            <ul className="grid gap-3">
              {tagStats.map((item, index) => {
                const minutes = Math.floor(item.seconds / 60);
                return <li key={item.tag.id}><div className="mb-1 flex justify-between"><span>{item.tag.name}</span><span className="font-display text-[9px]">{minutes} min</span></div><XpBar value={minutes} max={maxTag} label={`${item.tag.name} focus minutes`} color={COLORS[index % COLORS.length] ?? "pink"} /></li>;
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Focus this week" color="lavender">
          <div className="grid h-36 grid-cols-7 items-end gap-2 border-b-[3px] border-foreground pt-5">
            {week.map((item) => (
              <div key={item.day} className={cn("flex h-full items-end justify-center rounded-t-md", item.day === today && "bg-butter/50")} title={`${item.minutes} focused minutes`}>
                <div className="relative w-full max-w-8 rounded-t-md border-[3px] border-b-0 border-foreground bg-lavender" style={{ height: `${Math.max(item.minutes ? 8 : 2, (item.minutes / maxWeek) * 100)}%` }}>
                  {item.minutes > 0 && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs">{item.minutes}</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-2 text-center font-display text-[7px]">
            {week.map((item) => <span key={item.day}>{keyToDate(item.day).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2)}</span>)}
          </div>
        </Panel>
      </div>

      {adding && <SessionDialog key="add" session={null} tags={state.focus.tags} today={today} onClose={() => setAdding(false)} onSave={(entry) => { saveFocusSession(entry); setAdding(false); toast("Session added. Nice work!"); }} />}
      {editing && <SessionDialog key={editing.id} session={editing} tags={state.focus.tags} today={today} onClose={() => setEditing(null)} onSave={(entry) => { saveFocusSession(entry, editing.id); setEditing(null); toast("Session updated"); }} />}
    </div>
  );
}

function SessionDialog({ session, tags, today, onClose, onSave }: { session: FocusSession | null; tags: FocusTag[]; today: string; onClose: () => void; onSave: (entry: Omit<FocusSession, "id">) => void }) {
  const [tagId, setTagId] = useState(session?.tagId ?? tags[0]?.id ?? "law");
  const [minutes, setMinutes] = useState(Math.max(1, Math.floor((session?.seconds ?? 1500) / 60)));
  const [time, setTime] = useState(session ? new Date(session.startedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
  const [mode, setMode] = useState<TimerMode>(session?.mode ?? "pomodoro");
  const [completed, setCompleted] = useState(session?.completed ?? false);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="chunky bg-folder font-sans text-lg">
        <DialogHeader><DialogTitle className="font-heading text-2xl">{session ? "Edit focus session" : "Add a focus session"}</DialogTitle><DialogDescription className="text-base">Log a little work you did away from the timer. It earns Focus XP too.</DialogDescription></DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          const startedAt = session ? new Date(session.startedAt) : new Date(`${today}T12:00:00`);
          const [hours = 0, mins = 0] = time.split(":").map(Number);
          startedAt.setHours(hours, mins, 0, 0);
          onSave({ tagId, startedAt: startedAt.getTime(), seconds: minutes * 60, mode, completed, ...(session?.target ? { target: session.target } : {}) });
        }}>
          <label className="grid gap-1"><span>Tag</span><select value={tagId} onChange={(e) => setTagId(e.target.value)} className={field}>{tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1"><span>Start time</span><input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={field} /></label>
            <label className="grid gap-1"><span>Minutes</span><input type="number" required min={1} max={1440} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={field} /></label>
          </div>
          <label className="grid gap-1"><span>Timer mode</span><select value={mode} onChange={(e) => setMode(e.target.value as TimerMode)} className={field}><option value="pomodoro">Pomodoro</option><option value="stopwatch">Stopwatch</option></select></label>
          <label className="flex items-center gap-2 rounded-xl bg-card p-3"><input type="checkbox" checked={completed} onChange={(e) => setCompleted(e.target.checked)} className="size-5 accent-[var(--pink)]" /> Completed pomodoro <PixelTomato className="size-5" /></label>
          <DialogFooter><ChunkyButton color="card" onClick={onClose}>Cancel</ChunkyButton><ChunkyButton type="submit" color="mint"><Clock3 className="size-4" /> Save session</ChunkyButton></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
