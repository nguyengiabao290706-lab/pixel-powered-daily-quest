import { z } from "zod";

import { CLASS_WEEKS, PLAN, SUBJECTS as SUBJECT_LIST, WEEKLY_CLASSES, type PlanBlock } from "@/data/schedule";
import { defaultFocus, focusDataSchema, focusXp } from "@/lib/focus";

// Pure rules for Daily Quest: no browser APIs here, so tests and SSR can import it.

export const BLOCK_TYPES = ["class", "study", "project", "rest", "exam", "random"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
export type BlockStatus = "none" | "progress" | "partial" | "done";
export type HabitStatus = "none" | "tiny" | "full";
export const MOODS = ["happy", "okay", "cozy", "tired", "sparkly", "meh"] as const;
export type Mood = (typeof MOODS)[number];
export type Stamp = "sticker" | "gold";

export const BLOCK_XP: Record<BlockStatus, number> = { none: 0, progress: 0, partial: 5, done: 10 };
export const HABIT_XP: Record<HabitStatus, number> = { none: 0, tiny: 3, full: 6 };
export const TODO_XP = 3;
export const COMPLETE_DAY_XP = 20;
export const GRACE_TOKENS_PER_WEEK = 2;

/** Exams come from the schedule file, in date order. */
export const EXAMS = Object.entries(PLAN)
  .flatMap(([date, list]) =>
    list
      .filter((b) => b.type === "exam" && b.subject)
      .map((b) => ({ code: b.subject ?? "", date, time: b.time.split("-")[0] ?? "" })),
  )
  .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
export const SUBJECTS: string[] = SUBJECT_LIST.map((x) => x.code);

export const HABITS = [
  { id: "sleep", title: "Sleep before 23:30", tiny: "Lights out by midnight", icon: "Moon" },
  { id: "move", title: "Exercise for 15-20 min", tiny: "A 5 minute stretch", icon: "BicepsFlexed" },
  { id: "read", title: "Read a book", tiny: "Just one page", icon: "BookOpen" },
  { id: "tracker", title: "Tick the tracker tonight", tiny: "Tick one thing", icon: "ListChecks" },
] as const;

const blockSchema = z.object({
  id: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  type: z.enum(BLOCK_TYPES),
  subject: z.string().optional(),
});
const dayLogSchema = z.object({
  // Each ticked block keeps a snapshot, so the dashboard stays right after the schedule changes.
  blocks: z.record(
    z.string(),
    z.object({
      status: z.enum(["progress", "partial", "done"]),
      type: z.enum(BLOCK_TYPES),
      minutes: z.number(),
      subject: z.string().optional(),
    }),
  ),
  habits: z.record(z.string(), z.enum(["tiny", "full"])),
  mood: z.enum(MOODS).optional(),
  rough: z.boolean().optional(),
  stamp: z.enum(["sticker", "gold"]).optional(),
  todos: z
    .array(z.object({ id: z.string(), text: z.string(), done: z.boolean(), carried: z.boolean().optional() }))
    .optional(),
  reward: z.string().optional(),
  claimed: z.boolean().optional(),
  /** Stored when the day changes, like the stamp, so schedule edits don't rewrite the past. */
  complete: z.boolean().optional(),
});
const journalEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(["daily", "future"]),
  title: z.string(),
  body: z.string(),
  /** Day the entry was written (YYYY-MM-DD). */
  created: z.string(),
  /** Future letters only: stays sealed until this day. */
  openOn: z.string().optional(),
});
const stateSchema = z.object({
  version: z.literal(2),
  /** Title edits, by block id. The schedule itself lives in src/data/schedule.ts. */
  titles: z.record(z.string(), z.string()).default({}),
  log: z.record(z.string(), dayLogSchema),
  journal: z.array(journalEntrySchema).default([]),
  /** Activities added by hand on the Today timeline, by date. The schedule file is never changed. */
  extras: z.record(z.string(), z.array(blockSchema)).default({}),
  /** Focus presets, buddies and completed session history. Running timers stay in localStorage. */
  focus: focusDataSchema.default(defaultFocus()),
});

export type TimeBlock = z.infer<typeof blockSchema>;
export type DayLog = z.infer<typeof dayLogSchema>;
export type Todo = NonNullable<DayLog["todos"]>[number];
export type QuestState = z.infer<typeof stateSchema>;
export type JournalEntry = z.infer<typeof journalEntrySchema>;
export type JournalKind = JournalEntry["kind"];

export const EMPTY_DAY: DayLog = { blocks: {}, habits: {} };

export const DEFAULT_STATE: QuestState = {
  version: 2,
  titles: {},
  log: {},
  journal: [],
  extras: {},
  focus: defaultFocus(),
};

/** A future letter stays sealed until its open-on day arrives. */
export function isSealed(entry: JournalEntry, today: string): boolean {
  return entry.kind === "future" && !!entry.openOn && !!today && entry.openOn > today;
}

/** Newest first. */
export function sortJournal(entries: JournalEntry[]): JournalEntry[] {
  return [...entries].sort((a, b) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id));
}

export function parseState(raw: string | null): QuestState {
  if (!raw) return DEFAULT_STATE;
  try {
    const result = stateSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : DEFAULT_STATE;
  } catch {
    return DEFAULT_STATE;
  }
}

/* ---------- dates ---------- */

export function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
}

export function addDays(key: string, n: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** Monday of the week the day falls in. */
export function weekStart(key: string): string {
  const dow = (keyToDate(key).getDay() + 6) % 7;
  return addDays(key, -dow);
}

export function weekDays(key: string): string[] {
  const start = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function daysUntil(today: string, date: string): number {
  return Math.round((keyToDate(date).getTime() - keyToDate(today).getTime()) / 86_400_000);
}

/* ---------- blocks and habits ---------- */

/** Class and exam blocks are display-only. */
export function isTickable(type: BlockType): boolean {
  return type !== "class" && type !== "exam";
}

export function minutesOf(block: Pick<TimeBlock, "start" | "end">): number {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  return Math.max(0, toMin(block.end) - toMin(block.start));
}

export function nextBlockStatus(s: BlockStatus): BlockStatus {
  return s === "none" ? "progress" : s === "progress" ? "partial" : s === "partial" ? "done" : "none";
}

/** One tick only: empty or done. Old "tiny" saves count as ticked and untick on tap. */
export function nextHabitStatus(s: HabitStatus): HabitStatus {
  return s === "none" ? "full" : "none";
}

/** The fixed daily schedule, plus any exam that falls on this day. */
function toBlock(day: string, p: PlanBlock, titles: Record<string, string>): TimeBlock {
  const [start = "", end = ""] = p.time.split("-");
  const id = `${day}-${start}-${p.type}`;
  return {
    id,
    title: titles[id] ?? p.title,
    start,
    end,
    type: p.type,
    ...(p.subject ? { subject: p.subject } : {}),
  };
}

/** Weekly classes inside CLASS_WEEKS, plus that date's own blocks from the schedule file. */
export function blocksForDay(state: QuestState, day: string): TimeBlock[] {
  const classes =
    day >= CLASS_WEEKS.from && day <= CLASS_WEEKS.to ? (WEEKLY_CLASSES[keyToDate(day).getDay()] ?? []) : [];
  return [...classes, ...(PLAN[day] ?? [])]
    .map((p) => toBlock(day, p, state.titles))
    .concat((state.extras[day] ?? []).map((b) => ({ ...b, title: state.titles[b.id] ?? b.title })))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Hand-added activities have ids starting with "x-". */
export function isExtraBlock(id: string): boolean {
  return id.startsWith("x-");
}

export function addExtraBlock(state: QuestState, day: string, block: Omit<TimeBlock, "id">, id: string): QuestState {
  const title = block.title.trim();
  if (!title || !block.start || (block.end && block.end <= block.start)) return state;
  const b: TimeBlock = { ...block, title, id: `x-${id}` };
  return { ...state, extras: { ...state.extras, [day]: [...(state.extras[day] ?? []), b] } };
}

/** Removes a hand-added activity and any tick it had, so its XP goes too. */
export function removeExtraBlock(state: QuestState, day: string, id: string): QuestState {
  const list = (state.extras[day] ?? []).filter((b) => b.id !== id);
  const extras = { ...state.extras };
  if (list.length) extras[day] = list;
  else delete extras[day];
  const log = state.log[day];
  if (!log?.blocks[id]) return { ...state, extras };
  const blocks = { ...log.blocks };
  delete blocks[id];
  return { ...state, extras, log: { ...state.log, [day]: { ...log, blocks } } };
}

export function renameBlock(state: QuestState, id: string, title: string): QuestState {
  const t = title.trim();
  if (!t) return state;
  return { ...state, titles: { ...state.titles, [id]: t } };
}

export function dayOf(state: QuestState, day: string): DayLog {
  return state.log[day] ?? EMPTY_DAY;
}

/**
 * Sticker: at least one study block done and one habit ticked (tiny counts).
 * Gold star: every tickable block done and every habit ticked, or, on a rough day,
 * just one study block and one habit.
 */
export function stampFor(day: DayLog, blocks: TimeBlock[]): Stamp | null {
  if (dayProgress(day, blocks).complete) return "gold";
  const studyDone = Object.values(day.blocks).some((b) => b.type === "study" && b.status === "done");
  const habitDone = Object.keys(day.habits).length > 0;
  if (!studyDone || !habitDone) return null;
  if (day.rough) return "gold";
  const allBlocks = blocks
    .filter((b) => isTickable(b.type))
    .every((b) => day.blocks[b.id]?.status === "done");
  const allHabits = HABITS.every((h) => day.habits[h.id]);
  return allBlocks && allHabits ? "gold" : "sticker";
}

/**
 * Reward progress: every tickable block (class and exam excluded) at least partial,
 * every habit at least tiny, and every to-do checked. No to-dos: only blocks and habits count.
 */
export function dayProgress(day: DayLog, blocks: TimeBlock[]) {
  const tickable = blocks.filter((b) => isTickable(b.type));
  const todos = day.todos ?? [];
  const total = tickable.length + HABITS.length + todos.length;
  const done =
    tickable.filter((b) => {
      const st = day.blocks[b.id]?.status;
      return st === "partial" || st === "done";
    }).length +
    HABITS.filter((h) => day.habits[h.id]).length +
    todos.filter((t) => t.done).length;
  return { done, total, complete: total > 0 && done === total };
}

function withDay(state: QuestState, day: string, change: (d: DayLog) => DayLog): QuestState {
  const { stamp: _old, complete: _c, ...next } = change(dayOf(state, day));
  const blocks = blocksForDay(state, day);
  const stamp = stampFor(next, blocks);
  const complete = dayProgress(next, blocks).complete;
  return {
    ...state,
    log: {
      ...state.log,
      [day]: { ...next, ...(stamp ? { stamp } : {}), ...(complete ? { complete: true } : {}) },
    },
  };
}

/* ---------- to-dos and reward ---------- */

export function addTodo(state: QuestState, day: string, id: string, text: string, carried = false): QuestState {
  const t = text.trim();
  if (!t) return state;
  const todo: Todo = carried ? { id, text: t, done: false, carried: true } : { id, text: t, done: false };
  return withDay(state, day, (d) => ({ ...d, todos: [...(d.todos ?? []), todo] }));
}

export function updateTodo(state: QuestState, day: string, id: string, patch: Partial<Pick<Todo, "text" | "done">>): QuestState {
  return withDay(state, day, (d) => ({
    ...d,
    todos: (d.todos ?? []).map((t) => (t.id === id ? { ...t, ...patch } : t)),
  }));
}

export function removeTodo(state: QuestState, day: string, id: string): QuestState {
  return withDay(state, day, (d) => ({ ...d, todos: (d.todos ?? []).filter((t) => t.id !== id) }));
}

/** Moves an unfinished to-do to the next day, marked as carried over. */
export function moveTodoToTomorrow(state: QuestState, day: string, id: string): QuestState {
  const todo = dayOf(state, day).todos?.find((t) => t.id === id);
  if (!todo) return state;
  return addTodo(removeTodo(state, day, id), addDays(day, 1), id, todo.text, true);
}

export function setReward(state: QuestState, day: string, reward: string): QuestState {
  return withDay(state, day, (d) => {
    const { reward: _r, ...rest } = d;
    return reward ? { ...rest, reward } : rest;
  });
}

export function claimReward(state: QuestState, day: string): QuestState {
  return withDay(state, day, (d) => ({ ...d, claimed: true }));
}

export function setBlockStatus(
  state: QuestState,
  day: string,
  block: TimeBlock,
  status: BlockStatus,
): QuestState {
  if (!isTickable(block.type)) return state;
  return withDay(state, day, (d) => {
    const blocks = { ...d.blocks };
    if (status === "none") delete blocks[block.id];
    else
      blocks[block.id] = {
        status,
        type: block.type,
        minutes: minutesOf(block),
        ...(block.subject ? { subject: block.subject } : {}),
      };
    return { ...d, blocks };
  });
}

export function setHabitStatus(
  state: QuestState,
  day: string,
  habitId: string,
  status: HabitStatus,
): QuestState {
  return withDay(state, day, (d) => {
    const habits = { ...d.habits };
    if (status === "none") delete habits[habitId];
    else habits[habitId] = status;
    return { ...d, habits };
  });
}

export function setMood(state: QuestState, day: string, mood: Mood | null): QuestState {
  return withDay(state, day, (d) => {
    const { mood: _m, ...rest } = d;
    return mood ? { ...rest, mood } : rest;
  });
}

export function setRough(state: QuestState, day: string, rough: boolean): QuestState {
  return withDay(state, day, (d) => {
    const { rough: _r, ...rest } = d;
    return rough ? { ...rest, rough: true } : rest;
  });
}

/* ---------- XP and levels ---------- */

/** XP is the sum of everything ticked, so it can never go below zero. */
export function totalXp(state: QuestState): number {
  let xp = 0;
  for (const day of Object.values(state.log)) {
    for (const b of Object.values(day.blocks)) xp += BLOCK_XP[b.status];
    for (const h of Object.values(day.habits)) xp += HABIT_XP[h];
    for (const t of day.todos ?? []) if (t.done) xp += TODO_XP;
    if (day.complete) xp += COMPLETE_DAY_XP;
  }
  xp += focusXp(state.focus.sessions);
  return xp;
}

export const LEVELS = [
  { name: "Seed", at: 0 },
  { name: "Sprout", at: 100 },
  { name: "Seedling", at: 300 },
  { name: "Little Plant", at: 600 },
  { name: "Blooming Flower", at: 1000 },
] as const;

export function levelInfo(xp: number) {
  let index = 0;
  LEVELS.forEach((l, i) => {
    if (xp >= l.at) index = i;
  });
  const current = LEVELS[index] ?? LEVELS[0];
  const next = LEVELS[index + 1];
  return {
    level: index + 1,
    name: current.name,
    into: xp - current.at,
    needed: next ? next.at - current.at : 0,
    nextName: next ? next.name : null,
  };
}

/* ---------- stamps and soft streak ---------- */

/**
 * A stamped day grows the streak. A missed day uses one of the week's grace tokens
 * (2 per Monday-Sunday week) automatically, so the streak carries on. Only when a
 * week's tokens are used up does a new streak begin. Today is never counted as missed.
 */
export function streakInfo(log: QuestState["log"], today: string) {
  const stamped = new Set(
    Object.entries(log)
      .filter(([day, d]) => d.stamp && day <= today)
      .map(([day]) => day),
  );
  const first = [...stamped].sort()[0];
  const base = { current: 0, best: 0, tokensLeft: GRACE_TOKENS_PER_WEEK, totalStamps: stamped.size, welcomeBack: false };
  if (!first) return base;

  const last = stamped.has(today) ? today : addDays(today, -1);
  let run = 0;
  let best = 0;
  let tokens = GRACE_TOKENS_PER_WEEK;
  let week = weekStart(first);
  let welcomeBack = false;
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const w = weekStart(d);
    if (w !== week) {
      week = w;
      tokens = GRACE_TOKENS_PER_WEEK;
    }
    if (stamped.has(d)) {
      run++;
      best = Math.max(best, run);
      if (run >= 2) welcomeBack = false;
    } else if (run > 0 && tokens > 0) {
      tokens--;
    } else if (run > 0) {
      run = 0;
      welcomeBack = true;
    }
  }
  if (weekStart(today) !== week) tokens = GRACE_TOKENS_PER_WEEK;
  return { ...base, current: run, best, tokensLeft: tokens, welcomeBack };
}

/* ---------- dashboard ---------- */

/**
 * Actual Focus minutes win for a linked block. A done block is the fallback only when it has no
 * linked Focus session, so planned and focused minutes can never be counted together.
 */
export function weekMinutes(state: QuestState, today: string) {
  return weekDays(today).map((day) => {
    const blocks = blocksForDay(state, day);
    const linked = new Set<string>();
    let studySeconds = 0;
    let projectSeconds = 0;
    for (const session of state.focus.sessions) {
      if (dateKey(new Date(session.startedAt)) !== day) continue;
      const target = session.target;
      const block = target?.kind === "block" ? blocks.find((b) => b.id === target.id) : undefined;
      if (target?.kind === "block") linked.add(target.id);
      const type = target?.blockType ?? block?.type;
      if (type === "project" || (!type && session.tagId === "project")) projectSeconds += session.seconds;
      else studySeconds += session.seconds;
    }
    let study = Math.floor(studySeconds / 60);
    let project = Math.floor(projectSeconds / 60);
    for (const [id, b] of Object.entries(dayOf(state, day).blocks)) {
      if (b.status === "done" && !linked.has(id)) {
        if (b.type === "study") study += b.minutes;
        if (b.type === "project") project += b.minutes;
      }
    }
    return { day, study, project };
  });
}

/** Per subject: study blocks done this week out of the blocks the schedule plans for the week. */
export function subjectProgress(state: QuestState, today: string) {
  const days = weekDays(today);
  return SUBJECTS.map((subject) => {
    const planned = days.flatMap((d) => blocksForDay(state, d)).filter((b) => b.type === "study" && b.subject === subject).length;
    let done = 0;
    for (const day of days) {
      for (const b of Object.values(dayOf(state, day).blocks)) {
        if (b.type === "study" && b.subject === subject && b.status === "done") done++;
      }
    }
    return { subject, done, planned };
  });
}
