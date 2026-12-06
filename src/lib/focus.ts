import { z } from "zod";

// Pure Focus rules. Browser clocks and storage live in the Focus route, never here.
export const TIMER_MODES = ["pomodoro", "stopwatch"] as const;
export type TimerMode = (typeof TIMER_MODES)[number];
export const BUDDIES = ["cat", "bunny", "frog", "duck", "bear"] as const;
export type Buddy = (typeof BUDDIES)[number];

export const focusTagSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(40),
  focus: z.number().int().min(1).max(240),
  shortBreak: z.number().int().min(1).max(120),
  longBreak: z.number().int().min(1).max(180),
  mode: z.enum(TIMER_MODES),
});
export type FocusTag = z.infer<typeof focusTagSchema>;

export const focusTargetSchema = z.object({
  kind: z.enum(["block", "todo"]),
  id: z.string().min(1),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().max(160),
  plannedMinutes: z.number().int().positive().max(1440).optional(),
  blockType: z.enum(["study", "project"]).optional(),
});
export type FocusTarget = z.infer<typeof focusTargetSchema>;

export const focusSessionSchema = z.object({
  id: z.string().min(1),
  tagId: z.string().min(1),
  startedAt: z.number().int().nonnegative(),
  seconds: z.number().int().nonnegative().max(86_400),
  mode: z.enum(TIMER_MODES),
  completed: z.boolean(),
  target: focusTargetSchema.optional(),
});
export type FocusSession = z.infer<typeof focusSessionSchema>;

export const focusDataSchema = z.object({
  tags: z.array(focusTagSchema).default([]),
  sessions: z.array(focusSessionSchema).default([]),
  autoBreak: z.boolean().default(true),
  autoFocus: z.boolean().default(false),
  buddy: z.enum(BUDDIES).default("cat"),
  selectedTag: z.string().default("study"),
});

export const DEFAULT_TAGS: FocusTag[] = [
  { id: "study", name: "Study", focus: 25, shortBreak: 5, longBreak: 15, mode: "pomodoro" },
  { id: "project", name: "Project", focus: 45, shortBreak: 10, longBreak: 20, mode: "pomodoro" },
  { id: "random", name: "Random", focus: 25, shortBreak: 5, longBreak: 15, mode: "pomodoro" },
];

/** Presets older saves may still carry. They are swapped for the three current ones on load. */
export const LEGACY_TAG_IDS = ["law", "kdoe408", "kdoe402", "kdoe305", "reading"] as const;

export type FocusData = z.infer<typeof focusDataSchema>;
export function defaultFocus(): FocusData {
  return {
    tags: DEFAULT_TAGS.map((tag) => ({ ...tag })),
    sessions: [],
    autoBreak: true,
    autoFocus: false,
    buddy: "cat",
    selectedTag: "study",
  };
}

export function withoutFocusTag(focus: FocusData, tagId: string): FocusData {
  if (focus.tags.length <= 1 || !focus.tags.some((tag) => tag.id === tagId)) return focus;
  const tags = focus.tags.filter((tag) => tag.id !== tagId);
  return {
    ...focus,
    tags,
    selectedTag: focus.selectedTag === tagId ? (tags[0]?.id ?? "study") : focus.selectedTag,
  };
}

/**
 * Older saves carried the subject presets (Law, KDOE408...). The Focus tab now offers exactly
 * Study, Project and Random, so those are swapped in while any tag the user made by hand is kept.
 * Past sessions are never touched — they keep their own tag id.
 */
export function withFocusTags(focus: FocusData): FocusData {
  if (!focus.tags.some((tag) => (LEGACY_TAG_IDS as readonly string[]).includes(tag.id))) return focus;
  const tags = [...DEFAULT_TAGS.map((tag) => ({ ...tag })), ...focus.tags.filter((tag) => !(LEGACY_TAG_IDS as readonly string[]).includes(tag.id))];
  return {
    ...focus,
    tags,
    selectedTag: tags.some((tag) => tag.id === focus.selectedTag) ? focus.selectedTag : (tags[0]?.id ?? "study"),
  };
}

export const BUDDY_UNLOCKS: Array<{ id: Buddy; name: string; xp: number }> = [
  { id: "cat", name: "Mochi", xp: 0 },
  { id: "bunny", name: "Momo", xp: 100 },
  { id: "frog", name: "Nibbles", xp: 300 },
  { id: "duck", name: "Puddles", xp: 600 },
  { id: "bear", name: "Toastie", xp: 1000 },
];

export const BREAK_TIPS = [
  { title: "Roll your shoulders", text: "Slow circles, back and forward. Let them drop away from your ears." },
  { title: "A little water break", text: "Take a few sips. Your future self says thank you!" },
  { title: "Look far away", text: "Find something distant and rest your eyes for twenty seconds." },
  { title: "Stand up tall", text: "A gentle stretch counts. No need to rush back." },
] as const;

export interface FocusTimer {
  phase: "focus" | "shortBreak" | "longBreak";
  status: "running" | "paused";
  mode: TimerMode;
  tagId: string;
  /** The actual beginning of this focus session or break, including paused time. */
  startedAt: number;
  /** Null while paused. Elapsed time is accumulated plus the current running segment. */
  resumedAt: number | null;
  accumulatedMs: number;
  /** Countdown phases only; null for paused timers and stopwatches. */
  endAt: number | null;
  durationMs: number;
  target?: FocusTarget;
}

export function elapsedMs(timer: FocusTimer, now: number): number {
  const segment = timer.resumedAt === null ? 0 : Math.max(0, now - timer.resumedAt);
  return Math.max(0, timer.accumulatedMs + segment);
}

export function remainingMs(timer: FocusTimer, now: number): number {
  if (timer.mode === "stopwatch" && timer.phase === "focus") return Number.POSITIVE_INFINITY;
  return Math.max(0, timer.durationMs - elapsedMs(timer, now));
}

export function phaseComplete(timer: FocusTimer, now: number): boolean {
  return timer.status === "running" && remainingMs(timer, now) === 0;
}

export function pauseTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.status === "paused") return timer;
  return { ...timer, status: "paused", resumedAt: null, endAt: null, accumulatedMs: elapsedMs(timer, now) };
}

export function resumeTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.status === "running") return timer;
  const elapsed = timer.accumulatedMs;
  const countdown = timer.phase !== "focus" || timer.mode === "pomodoro";
  return {
    ...timer,
    status: "running",
    resumedAt: now,
    endAt: countdown ? now + Math.max(0, timer.durationMs - elapsed) : null,
  };
}

export function startTimer({
  now,
  phase = "focus",
  mode,
  tagId,
  durationMinutes,
  target,
}: {
  now: number;
  phase?: FocusTimer["phase"];
  mode: TimerMode;
  tagId: string;
  durationMinutes: number;
  target?: FocusTarget;
}): FocusTimer {
  const durationMs = Math.max(1, Math.round(durationMinutes * 60_000));
  const countdown = phase !== "focus" || mode === "pomodoro";
  return {
    phase,
    status: "running",
    mode,
    tagId,
    startedAt: now,
    resumedAt: now,
    accumulatedMs: 0,
    endAt: countdown ? now + durationMs : null,
    durationMs,
    ...(target ? { target } : {}),
  };
}

export function timerProgress(timer: FocusTimer, now: number): number {
  return Math.min(1, elapsedMs(timer, now) / Math.max(1, timer.durationMs));
}

export function formatTimer(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const mmss = `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  return hours > 0 ? `${String(hours).padStart(2, "0")}:${mmss}` : mmss;
}

/** The break after focus number 4, 8, 12... is long. */
export function breakAfter(completedFocusSessions: number): "shortBreak" | "longBreak" {
  return completedFocusSessions > 0 && completedFocusSessions % 4 === 0 ? "longBreak" : "shortBreak";
}

/** Focus XP accumulates across sessions, so small efforts are not discarded. */
export function focusXp(sessions: FocusSession[]): number {
  return Math.floor(sessions.reduce((sum, session) => sum + session.seconds, 0) / 300);
}

export function focusedMinutes(sessions: FocusSession[]): number {
  return Math.floor(sessions.reduce((sum, session) => sum + session.seconds, 0) / 60);
}

export function suggestedBlockStatus(session: FocusSession): "done" | "partial" | null {
  if (session.target?.kind !== "block") return null;
  return Math.floor(session.seconds / 60) >= (session.target.plannedMinutes ?? 0) ? "done" : "partial";
}

export const timerStorageSchema = z.object({
  phase: z.enum(["focus", "shortBreak", "longBreak"]),
  status: z.enum(["running", "paused"]),
  mode: z.enum(TIMER_MODES),
  tagId: z.string().min(1),
  startedAt: z.number().int().nonnegative(),
  resumedAt: z.number().int().nonnegative().nullable(),
  accumulatedMs: z.number().nonnegative(),
  endAt: z.number().int().nonnegative().nullable(),
  durationMs: z.number().positive(),
  target: focusTargetSchema.optional(),
});

export function parseTimer(raw: string | null): FocusTimer | null {
  if (!raw) return null;
  try {
    const parsed = timerStorageSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const { target, ...rest } = parsed.data;
    return { ...rest, ...(target ? { target } : {}) };
  } catch {
    return null;
  }
}
