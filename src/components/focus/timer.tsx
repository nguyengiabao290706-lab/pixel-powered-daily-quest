import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, BellRing, Coffee, Pencil, Pause, Play, Settings2, Square, TimerReset, Trash2 } from "lucide-react";
import { PixelTomato } from "@/components/focus/pixel-tomato";
import { toast } from "sonner";

import { BuddyPicker, BuddyStage } from "@/components/focus/buddy";
import { ChunkyButton } from "@/components/quest/parts";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuest } from "@/hooks/use-quest";
import {
  breakAfter,
  elapsedMs,
  formatTimer,
  parseTimer,
  pauseTimer,
  phaseComplete,
  remainingMs,
  resumeTimer,
  startTimer,
  suggestedBlockStatus,
  timerProgress,
  type FocusSession,
  type FocusTag,
  type FocusTarget,
  type FocusTimer as TimerState,
  type TimerMode,
} from "@/lib/focus";
import { blocksForDay, dayOf, minutesOf, totalXp } from "@/lib/quest";
import { cn } from "@/lib/utils";

const TIMER_KEY = "daily-quest:focus-timer:v1";
const field = "h-11 w-full min-w-0 rounded-xl border-[3px] border-foreground bg-card px-3 outline-hidden focus:bg-butter/30";

type Popup = { title: string; text: string; action: "break" | "focus" | null } | null;

export function FocusTimer() {
  const { state, today, saveFocusSession, saveFocusTag, removeFocusTag, setFocusPreference, markBlock } = useQuest();
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(0);
  const [targetKey, setTargetKey] = useState("");
  const [presetOpen, setPresetOpen] = useState(false);
  const [newTagOpen, setNewTagOpen] = useState(false);
  const [popup, setPopup] = useState<Popup>(null);
  const [suggestion, setSuggestion] = useState<FocusSession | null>(null);
  const [celebration, setCelebration] = useState(0);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("default");
  const audio = useRef<AudioContext | null>(null);
  const finishing = useRef<number | null>(null);
  const selectedTag = state.focus.tags.find((tag) => tag.id === state.focus.selectedTag) ?? state.focus.tags[0] ?? {
    id: "law", name: "Law", focus: 25, shortBreak: 5, longBreak: 15, mode: "pomodoro" as const,
  };
  const activeTag = timer ? state.focus.tags.find((tag) => tag.id === timer.tagId) : selectedTag;
  const blocks = blocksForDay(state, today).filter((block) => block.type === "study" || block.type === "project");
  const todos = (dayOf(state, today).todos ?? []).filter((todo) => !todo.done);
  const completed = state.focus.sessions.filter((session) => session.completed && session.mode === "pomodoro").length;
  const target = useMemo((): FocusTarget | undefined => {
    const [kind, ...parts] = targetKey.split(":");
    const id = parts.join(":");
    if (!id) return undefined;
    if (kind === "block") {
      const block = blocks.find((item) => item.id === id);
      return block ? { kind: "block", id, day: today, title: block.title, plannedMinutes: minutesOf(block), blockType: block.type as "study" | "project" } : undefined;
    }
    const todo = todos.find((item) => item.id === id);
    return todo ? { kind: "todo", id, day: today, title: todo.text } : undefined;
  }, [blocks, targetKey, today, todos]);

  useEffect(() => {
    setNow(Date.now());
    try {
      setTimer(parseTimer(window.localStorage.getItem(TIMER_KEY)));
    } catch {
      setTimer(null);
    }
    setNotificationPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    setReady(true);
    const clock = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      if (timer) window.localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
      else window.localStorage.removeItem(TIMER_KEY);
    } catch {
      // The timer still works in this tab if browser storage is unavailable.
    }
  }, [ready, timer]);

  const primeAudio = () => {
    try {
      audio.current ??= new AudioContext();
      if (audio.current.state === "suspended") void audio.current.resume();
    } catch {
      // Chimes are optional; the friendly visual popup still appears.
    }
  };
  const chime = () => {
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      [523.25, 659.25].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, context.currentTime + index * 0.18);
        gain.gain.linearRampToValueAtTime(0.08, context.currentTime + index * 0.18 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + index * 0.18 + 0.5);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(context.currentTime + index * 0.18);
        oscillator.stop(context.currentTime + index * 0.18 + 0.55);
      });
    } catch {
      // Silent browsers are welcome too.
    }
  };
  const askNotifications = async () => {
    if (typeof Notification === "undefined") return;
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setNotificationPermission(permission);
  };
  const notify = (title: string, body: string) => {
    try {
      if (document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(title, { body });
    } catch {
      // Some mobile browsers require a service worker; the in-app popup still works.
    }
  };

  const startFocus = useCallback(() => {
    const at = Date.now();
    primeAudio();
    void askNotifications();
    setTimer(startTimer({ now: at, mode: selectedTag.mode, tagId: selectedTag.id, durationMinutes: selectedTag.focus, ...(target ? { target } : {}) }));
    setNow(at);
    setSuggestion(null);
    finishing.current = null;
  }, [selectedTag, target]);

  const startBreak = (completedCount: number) => {
    const at = Date.now();
    const phase = breakAfter(completedCount);
    const minutes = phase === "longBreak" ? selectedTag.longBreak : selectedTag.shortBreak;
    setTimer(startTimer({ now: at, phase, mode: "pomodoro", tagId: selectedTag.id, durationMinutes: minutes }));
    setNow(at);
    finishing.current = null;
  };

  const finishPhase = useCallback((finished: TimerState) => {
    const at = Date.now();
    chime();
    if (finished.phase === "focus") {
      const session: Omit<FocusSession, "id"> = {
        tagId: finished.tagId,
        startedAt: finished.startedAt,
        seconds: Math.round(finished.durationMs / 1000),
        mode: finished.mode,
        completed: finished.mode === "pomodoro",
        ...(finished.target ? { target: finished.target } : {}),
      };
      saveFocusSession(session);
      const saved = { ...session, id: "pending" };
      if (suggestedBlockStatus(saved)) setSuggestion(saved);
      setCelebration((value) => value + 1);
      const nextCompleted = completed + 1;
      const long = breakAfter(nextCompleted) === "longBreak";
      notify("Focus complete!", `${Math.round(session.seconds / 60)} minutes with ${activeTag?.name ?? "your tag"}. Time for a gentle break.`);
      if (state.focus.autoBreak) startBreak(nextCompleted);
      else setTimer(null);
      setPopup({ title: "You did it!", text: `${Math.round(session.seconds / 60)} focused minutes. ${long ? "A long, cozy break is next." : "A little break is next."}`, action: state.focus.autoBreak ? null : "break" });
    } else {
      notify("Break complete", "A fresh little focus session is ready when you are.");
      if (state.focus.autoFocus) startFocus();
      else setTimer(null);
      setPopup({ title: "Welcome back!", text: state.focus.autoFocus ? "Your buddy has started the next focus with you." : "Ready for another gentle focus session?", action: state.focus.autoFocus ? null : "focus" });
    }
    setNow(at);
  }, [activeTag?.name, completed, saveFocusSession, startFocus, state.focus.autoBreak, state.focus.autoFocus]);

  useEffect(() => {
    if (!timer || !phaseComplete(timer, now) || finishing.current === timer.startedAt) return;
    finishing.current = timer.startedAt;
    finishPhase(timer);
  }, [finishPhase, now, timer]);

  if (!ready || !now) return <div className="chunky bg-card p-8 text-center"><TimerReset className="mx-auto size-8 animate-spin" /><p className="mt-3 font-display text-[9px]">Setting up your focus corner...</p></div>;

  const elapsed = timer ? elapsedMs(timer, now) : 0;
  const remaining = timer ? remainingMs(timer, now) : selectedTag.focus * 60_000;
  const shownMs = timer && timer.phase === "focus" && timer.mode === "stopwatch" ? elapsed : timer ? remaining : selectedTag.focus * 60_000;
  const progress = timer ? timerProgress(timer, now) : 0;
  const filled = Math.round(progress * 24);
  const paused = timer?.status === "paused";
  const phaseName = !timer ? "Ready for a little focus?" : timer.phase === "shortBreak" ? "Short break" : timer.phase === "longBreak" ? "Long break" : paused ? "Paused — take your time" : timer.mode === "stopwatch" ? "Stopwatch" : "Pomodoro";
  const linkedTarget = suggestion?.target?.kind === "block" ? suggestion.target : null;

  const stop = () => {
    if (!timer) return;
    if (timer.phase === "focus") {
      const seconds = Math.floor(elapsedMs(timer, Date.now()) / 1000);
      const session: Omit<FocusSession, "id"> = {
        tagId: timer.tagId,
        startedAt: timer.startedAt,
        seconds,
        mode: timer.mode,
        completed: false,
        ...(timer.target ? { target: timer.target } : {}),
      };
      saveFocusSession(session);
      const saved = { ...session, id: "pending" };
      if (suggestedBlockStatus(saved)) setSuggestion(saved);
      setPopup({ title: "Nice try!", text: `${Math.floor(seconds / 60)} minutes counted. Stopping early still moves you forward.`, action: null });
    }
    setTimer(null);
    finishing.current = null;
  };

  const chooseMode = (mode: TimerMode) => {
    if (timer || selectedTag.mode === mode) return;
    saveFocusTag({ ...selectedTag, mode });
  };

  return (
    <>
      <section className="chunky overflow-hidden bg-card">
          <header className="gloss flex items-center justify-between border-b-[3px] border-foreground bg-blush px-4 py-3">
            <h2 className="flex items-center gap-2 font-heading text-xl font-bold"><PixelTomato className="size-5" /> Focus timer</h2>
            <button type="button" onClick={() => void askNotifications()} disabled={notificationPermission === "unsupported"} className="inline-flex items-center gap-1.5 rounded-lg border-2 border-foreground bg-card px-2 py-1 text-sm" title="Browser notifications">
              {notificationPermission === "granted" ? <BellRing className="size-4" /> : <Bell className="size-4" />}
              {notificationPermission === "granted" ? "Notifications on" : notificationPermission === "denied" ? "Notifications blocked" : "Enable notifications"}
            </button>
          </header>

          <div className="p-3 sm:p-5">
            <div className="grid grid-cols-2 gap-2 rounded-xl border-[3px] border-foreground bg-folder p-1" aria-label="Timer mode">
              {(["pomodoro", "stopwatch"] as const).map((mode) => <button key={mode} type="button" disabled={!!timer} aria-pressed={selectedTag.mode === mode} onClick={() => chooseMode(mode)} className={cn("min-h-10 rounded-lg border-2 font-display text-[9px] uppercase", selectedTag.mode === mode ? "border-foreground bg-lavender" : "border-transparent", timer && "opacity-60")}>{mode}</button>)}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Focus tags">
              {state.focus.tags.map((tag) => <button key={tag.id} type="button" disabled={!!timer} aria-pressed={selectedTag.id === tag.id} onClick={() => setFocusPreference({ selectedTag: tag.id })} className={cn("min-h-10 rounded-full border-[3px] px-3 py-1.5 text-lg leading-none", selectedTag.id === tag.id ? "border-foreground bg-pink shadow-(--shadow-chunky-sm)" : "border-foreground/40 bg-card", !timer && "pressable")}>{tag.name}</button>)}
              <button type="button" disabled={!!timer} onClick={() => setNewTagOpen(true)} className="min-h-10 rounded-full border-[3px] border-dashed border-foreground bg-butter px-3 text-lg pressable">+ New tag</button>
            </div>
            <button type="button" disabled={!!timer} onClick={() => setPresetOpen(true)} className="mx-auto mt-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-base text-muted-foreground underline decoration-dotted underline-offset-4 disabled:opacity-50"><Settings2 className="size-4" /> Edit {selectedTag.name} preset</button>
            <p className="mt-1 text-center text-base text-muted-foreground">{selectedTag.focus} focus · {selectedTag.shortBreak} short · {selectedTag.longBreak} long</p>

            <BuddyStage buddy={state.focus.buddy} timer={timer} celebration={celebration} completedSessions={completed} />

            <div className="chunky relative mx-auto mt-4 max-w-2xl bg-foreground p-4 text-center text-card sm:p-6">
              <p className="font-display text-[9px] uppercase text-butter">{phaseName}</p>
              <p role="timer" aria-live="off" className="mt-3 font-display text-4xl tracking-wider sm:text-5xl">{formatTimer(shownMs)}</p>
              <div className="mt-5 grid grid-cols-12 gap-1" role="progressbar" aria-label="Timer progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                {Array.from({ length: 24 }, (_, index) => <span key={index} className={cn("h-3 border-2", index < filled ? "border-butter bg-butter" : "border-card/40 bg-card/10")} />)}
              </div>
              <p className="mt-3 text-base text-card/80">{!timer ? `${completed % 4} of 4 focus sessions toward a long break` : timer.phase === "focus" ? `${completed % 4} of 4 focus sessions toward a long break` : "Breathe in, breathe out. You're doing beautifully."}</p>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block font-display text-[8px] uppercase">What are you focusing on?</span>
              <select disabled={!!timer} value={targetKey} onChange={(event) => setTargetKey(event.target.value)} className={field}>
                <option value="">Anything lovely — no link</option>
                <optgroup label="Today's study and projects">{blocks.map((block) => <option key={block.id} value={`block:${block.id}`}>{block.start} · {block.title}</option>)}</optgroup>
                <optgroup label="Today's unchecked to-dos">{todos.map((todo) => <option key={todo.id} value={`todo:${todo.id}`}>{todo.text}</option>)}</optgroup>
              </select>
            </label>

            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {!timer || paused ? <ChunkyButton color="mint" className="min-w-32" onClick={paused ? () => setTimer(resumeTimer(timer, Date.now())) : startFocus}><Play className="size-4 fill-foreground" /> {paused ? "Resume" : "Start"}</ChunkyButton> : <ChunkyButton color="butter" className="min-w-32" onClick={() => setTimer(pauseTimer(timer, Date.now()))}><Pause className="size-4" /> Pause</ChunkyButton>}
              {timer && <ChunkyButton color="pink" onClick={stop}><Square className="size-4" /> Stop</ChunkyButton>}
            </div>
            <p className="mt-3 text-center text-base text-muted-foreground">Pause anytime. No streaks to break, no guilt — just come back when you're ready.</p>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <SwitchRow label="Auto-start break" checked={state.focus.autoBreak} onChange={(checked) => setFocusPreference({ autoBreak: checked })} />
              <SwitchRow label="Auto-start next focus" checked={state.focus.autoFocus} onChange={(checked) => setFocusPreference({ autoFocus: checked })} />
            </div>
            <BuddyPicker xp={totalXp(state)} buddy={state.focus.buddy} onSelect={(buddy) => setFocusPreference({ buddy })} />
          </div>
      </section>

      {suggestion && linkedTarget && (
        <div className="chunky-sm mt-4 flex flex-wrap items-center justify-between gap-3 bg-butter p-4" role="status">
          <div><p className="font-heading text-xl font-bold">Mark this block as {suggestedBlockStatus(suggestion)}?</p><p className="text-base">{linkedTarget.title} · {Math.floor(suggestion.seconds / 60)} focused minutes</p></div>
          <div className="flex gap-2"><ChunkyButton color="card" onClick={() => setSuggestion(null)}>Not now</ChunkyButton><ChunkyButton color="mint" onClick={() => {
            const block = blocksForDay(state, linkedTarget.day).find((item) => item.id === linkedTarget.id);
            const status = suggestedBlockStatus(suggestion);
            if (block && status) markBlock(linkedTarget.day, block, status);
            setSuggestion(null);
          }}>Yes, mark it</ChunkyButton></div>
        </div>
      )}

      <Dialog open={!!popup} onOpenChange={(open) => { if (!open) setPopup(null); }}>
        <DialogContent className="chunky bg-folder text-center font-sans text-lg">
          <DialogHeader><DialogTitle className="font-heading text-3xl">{popup?.title}</DialogTitle><DialogDescription className="text-lg">{popup?.text}</DialogDescription></DialogHeader>
          <div className="mx-auto grid size-16 place-items-center rounded-2xl border-[3px] border-foreground bg-butter"><Coffee className="size-8" /></div>
          <DialogFooter className="sm:justify-center">
            {popup?.action && <ChunkyButton color="mint" onClick={() => { const action = popup.action; setPopup(null); if (action === "focus") startFocus(); else startBreak(completed); }}><Play className="size-4" /> {popup.action === "focus" ? "Start focus" : "Start break"}</ChunkyButton>}
            <ChunkyButton color="card" onClick={() => setPopup(null)}>Okay</ChunkyButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {presetOpen && <PresetDialog key={selectedTag.id} tag={selectedTag} canDelete={state.focus.tags.length > 1} onClose={() => setPresetOpen(false)} onDelete={() => { removeFocusTag(selectedTag.id); setPresetOpen(false); toast("Preset deleted. Past sessions are still here."); }} onSave={(tag) => { saveFocusTag(tag); setPresetOpen(false); toast("Preset saved"); }} />}
      {newTagOpen && <PresetDialog key="new" tag={null} onClose={() => setNewTagOpen(false)} onSave={(tag) => { saveFocusTag(tag); setNewTagOpen(false); toast(`${tag.name} is ready!`); }} />}
    </>
  );
}

function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-12 items-center justify-between gap-2 rounded-xl border-2 border-foreground/40 bg-folder px-3 text-left"><span>{label}</span><span className={cn("relative h-7 w-12 shrink-0 rounded-full border-2 border-foreground", checked ? "bg-mint" : "bg-card")}><span className={cn("absolute left-0.5 top-0.5 size-4 rounded-full border-2 border-foreground bg-butter transition-transform", checked && "translate-x-5")} /></span></button>;
}

function PresetDialog({ tag, canDelete = true, onClose, onDelete, onSave }: { tag: FocusTag | null; canDelete?: boolean; onClose: () => void; onDelete?: () => void; onSave: (tag: FocusTag) => void }) {
  const [name, setName] = useState(tag?.name ?? "");
  const [focus, setFocus] = useState(tag?.focus ?? 25);
  const [shortBreak, setShortBreak] = useState(tag?.shortBreak ?? 5);
  const [longBreak, setLongBreak] = useState(tag?.longBreak ?? 15);
  const [mode, setMode] = useState<TimerMode>(tag?.mode ?? "pomodoro");
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="chunky bg-folder font-sans text-lg"><DialogHeader><DialogTitle className="font-heading text-2xl">{tag ? `${tag.name} preset` : "A new focus tag"}</DialogTitle><DialogDescription className="text-base">Minutes are only a guide. Pause or stop whenever you need.</DialogDescription></DialogHeader><form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); if (!name.trim()) return; onSave({ id: tag?.id ?? `tag-${Date.now()}`, name: name.trim(), focus, shortBreak, longBreak, mode }); }}>
    {!tag && <label className="grid gap-1"><span>Tag name</span><input autoFocus required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} className={field} placeholder="e.g. Thesis" /></label>}
    <div className="grid grid-cols-3 gap-2"><label className="grid gap-1"><span>Focus min</span><input aria-label="Focus minutes" type="number" min={1} max={240} required value={focus} onChange={(event) => setFocus(Number(event.target.value))} className={field} /></label><label className="grid gap-1"><span>Short min</span><input aria-label="Short break minutes" type="number" min={1} max={120} required value={shortBreak} onChange={(event) => setShortBreak(Number(event.target.value))} className={field} /></label><label className="grid gap-1"><span>Long min</span><input aria-label="Long break minutes" type="number" min={1} max={180} required value={longBreak} onChange={(event) => setLongBreak(Number(event.target.value))} className={field} /></label></div>
    <label className="grid gap-1"><span>Timer mode</span><select value={mode} onChange={(event) => setMode(event.target.value as TimerMode)} className={field}><option value="pomodoro">Pomodoro</option><option value="stopwatch">Stopwatch</option></select></label>
    <DialogFooter className="gap-2 sm:justify-between">
      {tag && onDelete ? <ChunkyButton color="pink" disabled={!canDelete} title={canDelete ? "Delete this preset" : "Keep at least one preset"} onClick={() => { if (window.confirm(`Delete the ${tag.name} preset? Past focus sessions will stay in your log.`)) onDelete(); }}><Trash2 className="size-4" /> Delete preset</ChunkyButton> : <span />}
      <div className="flex flex-wrap justify-end gap-2"><ChunkyButton color="card" onClick={onClose}>Cancel</ChunkyButton><ChunkyButton color="mint" type="submit"><Pencil className="size-4" /> Save preset</ChunkyButton></div>
    </DialogFooter>
  </form></DialogContent></Dialog>;
}
