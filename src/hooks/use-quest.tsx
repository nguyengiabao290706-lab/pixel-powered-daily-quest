import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { cloudStore } from "@/lib/quest-cloud";
import type { FocusData, FocusSession, FocusTag } from "@/lib/focus";
import { withoutFocusTag } from "@/lib/focus";
import { equal, hasProgress, mergeProgress, syncProgress } from "@/lib/quest-sync";

import {
  BLOCK_XP,
  COMPLETE_DAY_XP,
  TODO_XP,
  addTodo,
  addExtraBlock,
  removeExtraBlock,
  claimReward,
  moveTodoToTomorrow,
  removeTodo,
  renameBlock,
  setReward,
  updateTodo,
  DEFAULT_STATE,
  HABIT_XP,
  dateKey,
  dayOf,
  levelInfo,
  nextBlockStatus,
  nextHabitStatus,
  parseState,
  setBlockStatus,
  setHabitStatus,
  setMood,
  setRough,
  totalXp,
  type JournalEntry,
  type Mood,
  type QuestState,
  type TimeBlock,
} from "@/lib/quest";

const STORAGE_KEY = "daily-quest:v2";

const CHEERS = [
  "Nice one!",
  "You're on a roll!",
  "Look at you go!",
  "Sparkly work!",
  "That's the spirit!",
];

function pick(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)] ?? "Nice one!";
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + Math.random().toString(16).slice(2);
}

interface QuestContextValue {
  state: QuestState;
  user: User | null;
  syncStatus: "local" | "loading" | "saving" | "synced" | "offline" | "conflict";
  migrationPending: boolean;
  migrate: (importLocal: boolean) => void;
  resolveConflict: (prefer: "local" | "remote") => void;
  retrySync: () => void;
  /** False until the saved data has been read from this browser. */
  loaded: boolean;
  today: string;
  cycleBlock: (day: string, block: TimeBlock) => void;
  cycleHabit: (day: string, habitId: string) => void;
  pickMood: (day: string, mood: Mood) => void;
  toggleRough: (day: string) => void;
  renameBlock: (id: string, title: string) => void;
  saveEntry: (entry: Omit<JournalEntry, "id" | "created">, id?: string) => string;
  removeEntry: (id: string) => void;
  addTodo: (day: string, text: string) => void;
  toggleTodo: (day: string, id: string) => void;
  editTodo: (day: string, id: string, text: string) => void;
  deleteTodo: (day: string, id: string) => void;
  moveTodo: (day: string, id: string) => void;
  setReward: (day: string, reward: string) => void;
  addActivity: (day: string, block: Omit<TimeBlock, "id">) => void;
  removeActivity: (day: string, id: string) => void;
  saveFocusSession: (entry: Omit<FocusSession, "id">, id?: string) => string;
  removeFocusSession: (id: string) => void;
  saveFocusTag: (tag: FocusTag) => void;
  removeFocusTag: (id: string) => void;
  setFocusPreference: (patch: Partial<Pick<FocusData, "autoBreak" | "autoFocus" | "buddy" | "selectedTag">>) => void;
  markBlock: (day: string, block: TimeBlock, status: "done" | "partial") => void;
  claimReward: (day: string) => void;
  /** Replace all data with a backup; false when the file is not valid. */
  restore: (raw: string) => boolean;
}

const QuestContext = createContext<QuestContextValue | null>(null);

export function QuestProvider({
  children,
  user,
  authReady,
}: {
  children: ReactNode;
  user: User | null;
  authReady: boolean;
}) {
  const [state, setState] = useState<QuestState>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");
  const [syncStatus, setSyncStatus] = useState<QuestContextValue["syncStatus"]>("loading");
  const [migrationPending, setMigrationPending] = useState(false);
  const current = useRef(state);
  current.current = state;
  const base = useRef<QuestState>(DEFAULT_STATE);
  const revision = useRef<number | null>(null);
  const migration = useRef<QuestState>(DEFAULT_STATE);
  const pending = useRef(false);
  const conflict = useRef<{ base: QuestState; remote: QuestState } | null>(null);
  const retry = useRef<() => void>(() => {});
  const storageWarning = useRef(false);
  const cacheKey = user ? `${STORAGE_KEY}:account:${user.id}` : STORAGE_KEY;

  const readStorage = (key: string) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const persist = (next: QuestState) => {
    try {
      window.localStorage.setItem(
        cacheKey,
        JSON.stringify(
          user ? { state: next, base: base.current, revision: revision.current } : next,
        ),
      );
    } catch {
      if (!storageWarning.current)
        toast.error(
          "This browser cannot keep a backup. Download a JSON backup before closing if cloud saving is unavailable.",
        );
      storageWarning.current = true;
    }
  };

  // Read after hydration; legacy data is never deleted or replaced by account caches.
  useEffect(() => {
    setToday(dateKey(new Date()));
    const timer = window.setInterval(() => setToday(dateKey(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    const legacy = parseState(readStorage(STORAGE_KEY));
    if (!user) {
      setState(legacy);
      setLoaded(true);
      setSyncStatus("local");
      return;
    }
    let alive = true;
    let busy = false;
    const store = cloudStore(user.id);
    let cached: QuestState | null = null;
    try {
      const raw = readStorage(cacheKey);
      if (raw) {
        const envelope = JSON.parse(raw) as { state?: unknown; base?: unknown; revision?: unknown };
        const parsed = parseState(JSON.stringify(envelope.state));
        if (parsed !== DEFAULT_STATE) {
          cached = parsed;
          base.current = parseState(JSON.stringify(envelope.base));
          revision.current = typeof envelope.revision === "number" ? envelope.revision : null;
        }
      }
    } catch {
      /* The untouched legacy copy remains available. */
    }
    migration.current = legacy;
    pending.current = !cached && hasProgress(legacy);
    setMigrationPending(pending.current);
    current.current = cached ?? DEFAULT_STATE;
    setState(current.current);

    const run = async () => {
      if (!alive || busy || conflict.current || pending.current) return;
      busy = true;
      try {
        const snapshot = current.current;
        if (!equal(snapshot, base.current)) setSyncStatus("saving");
        const result = await syncProgress(store, base.current, snapshot);
        if (!alive) return;
        if (!result.saved) {
          conflict.current = { base: base.current, remote: result.remote?.state ?? DEFAULT_STATE };
          setSyncStatus("conflict");
          return;
        }
        base.current = result.remote?.state ?? result.state;
        revision.current = result.remote?.revision ?? null;
        // Preserve edits made while the request was in flight.
        const next = mergeProgress(snapshot, current.current, result.state).state;
        current.current = next;
        setState(next);
        persist(next);
        setSyncStatus(equal(next, base.current) ? "synced" : "saving");
      } catch {
        if (alive) setSyncStatus("offline");
      } finally {
        busy = false;
      }
    };
    retry.current = () => {
      void run();
    };
    const initialize = async () => {
      try {
        const remote = await store.read();
        if (!alive) return;
        const remoteState = remote?.state ?? DEFAULT_STATE;
        const merged = mergeProgress(base.current, current.current, remoteState);
        if (merged.conflicts.length) conflict.current = { base: base.current, remote: remoteState };
        else {
          base.current = remoteState;
          revision.current = remote?.revision ?? null;
          current.current = merged.state;
          setState(merged.state);
        }
        setSyncStatus(
          conflict.current
            ? "conflict"
            : equal(current.current, base.current)
              ? "synced"
              : "saving",
        );
      } catch {
        if (alive) setSyncStatus("offline");
      }
      if (alive) {
        setLoaded(true);
        if (!pending.current && !conflict.current) void run();
      }
    };
    void initialize();
    const timer = window.setInterval(() => {
      void run();
    }, 5000);
    const refresh = () => {
      if (document.visibilityState === "visible") void run();
    };
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      window.clearInterval(timer);
      retry.current = () => {};
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [authReady, user?.id]);

  useEffect(() => {
    if (!loaded || migrationPending) return;
    persist(state);
    if (user && !equal(state, base.current) && !conflict.current) {
      setSyncStatus("saving");
      const timer = window.setTimeout(() => retry.current(), 500);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [state, loaded, migrationPending]);

  const value = useMemo<QuestContextValue>(() => {
    const cheer = (next: QuestState, gained: number, note: string) => {
      const before = levelInfo(totalXp(state));
      const after = levelInfo(totalXp(next));
      const wasComplete = Object.values(state.log).filter((d) => d.complete).length;
      const nowComplete = Object.values(next.log).filter((d) => d.complete).length;
      if (nowComplete > wasComplete) {
        gained += COMPLETE_DAY_XP;
        note = "Day complete! Gold star earned!";
      }
      toast(
        after.level > before.level
          ? `LEVEL UP! You grew into a ${after.name}`
          : `+${gained} XP  ${note}`,
      );
    };
    return {
      state,
      user,
      syncStatus,
      migrationPending,
      migrate(importLocal) {
        if (importLocal) {
          const next = mergeProgress(DEFAULT_STATE, migration.current, current.current).state;
          current.current = next;
          setState(next);
        }
        pending.current = false;
        setMigrationPending(false);
        persist(current.current);
        retry.current();
      },
      resolveConflict(prefer) {
        const c = conflict.current;
        if (!c) return;
        const next = mergeProgress(c.base, current.current, c.remote, prefer).state;
        base.current = c.remote;
        conflict.current = null;
        current.current = next;
        setState(next);
        persist(next);
        retry.current();
      },
      retrySync() {
        retry.current();
      },
      loaded,
      today,
      cycleBlock(day, block) {
        const current = dayOf(state, day).blocks[block.id]?.status ?? "none";
        const status = nextBlockStatus(current);
        const next = setBlockStatus(state, day, block, status);
        setState(next);
        if (status === "done") cheer(next, BLOCK_XP.done, pick(CHEERS));
        if (status === "partial") cheer(next, BLOCK_XP.partial, "Every bit counts!");
      },
      cycleHabit(day, habitId) {
        const status = nextHabitStatus(dayOf(state, day).habits[habitId] ?? "none");
        const next = setHabitStatus(state, day, habitId, status);
        setState(next);
        if (status === "tiny") cheer(next, HABIT_XP.tiny, "Tiny wins count!");
        if (status === "full") cheer(next, HABIT_XP.full, pick(CHEERS));
      },
      pickMood(day, mood) {
        setState((s) => setMood(s, day, dayOf(s, day).mood === mood ? null : mood));
      },
      toggleRough(day) {
        setState((s) => setRough(s, day, !dayOf(s, day).rough));
      },
      renameBlock(id, title) {
        setState((s) => renameBlock(s, id, title));
      },
      saveEntry(entry, id) {
        const entryId = id ?? newId();
        const created = today || dateKey(new Date());
        setState((s) => ({
          ...s,
          journal: id
            ? s.journal.map((e) => (e.id === id ? { ...e, ...entry } : e))
            : [...s.journal, { ...entry, id: entryId, created }],
        }));
        return entryId;
      },
      removeEntry(id) {
        setState((s) => ({ ...s, journal: s.journal.filter((e) => e.id !== id) }));
      },
      addTodo(day, text) {
        setState((s) => addTodo(s, day, newId(), text));
      },
      toggleTodo(day, id) {
        const done = !dayOf(state, day).todos?.find((t) => t.id === id)?.done;
        const next = updateTodo(state, day, id, { done });
        setState(next);
        if (done) cheer(next, TODO_XP, pick(CHEERS));
      },
      editTodo(day, id, text) {
        if (text.trim()) setState((s) => updateTodo(s, day, id, { text: text.trim() }));
      },
      deleteTodo(day, id) {
        setState((s) => removeTodo(s, day, id));
      },
      moveTodo(day, id) {
        setState((s) => moveTodoToTomorrow(s, day, id));
        toast("Moved to tomorrow. No rush!");
      },
      setReward(day, reward) {
        setState((s) => setReward(s, day, reward));
      },
      addActivity(day, block) {
        setState((s) => addExtraBlock(s, day, block, newId()));
      },
      removeActivity(day, id) {
        setState((s) => removeExtraBlock(s, day, id));
      },
      saveFocusSession(entry, id) {
        const sessionId = id ?? newId();
        setState((s) => ({
          ...s,
          focus: {
            ...s.focus,
            sessions: id
              ? s.focus.sessions.map((session) => session.id === id ? { ...entry, id } : session)
              : [...s.focus.sessions, { ...entry, id: sessionId }],
          },
        }));
        return sessionId;
      },
      removeFocusSession(id) {
        setState((s) => ({ ...s, focus: { ...s.focus, sessions: s.focus.sessions.filter((session) => session.id !== id) } }));
      },
      saveFocusTag(tag) {
        setState((s) => ({
          ...s,
          focus: {
            ...s.focus,
            tags: s.focus.tags.some((item) => item.id === tag.id)
              ? s.focus.tags.map((item) => item.id === tag.id ? tag : item)
              : [...s.focus.tags, tag],
            selectedTag: tag.id,
          },
        }));
      },
      removeFocusTag(id) {
        setState((s) => ({ ...s, focus: withoutFocusTag(s.focus, id) }));
      },
      setFocusPreference(patch) {
        setState((s) => ({ ...s, focus: { ...s.focus, ...patch } }));
      },
      markBlock(day, block, status) {
        setState((s) => setBlockStatus(s, day, block, status));
        toast(status === "done" ? "Block marked done. Lovely work!" : "Block marked partial. Every minute counts!");
      },
      claimReward(day) {
        setState((s) => claimReward(s, day));
        toast("Enjoy your reward, you earned it!");
      },
      restore(raw) {
        const parsed = parseState(raw);
        if (parsed === DEFAULT_STATE) return false;
        setState(parsed);
        return true;
      },
    };
  }, [state, loaded, today, user, syncStatus, migrationPending]);

  return <QuestContext.Provider value={value}>{children}</QuestContext.Provider>;
}

export function useQuest(): QuestContextValue {
  const ctx = useContext(QuestContext);
  if (!ctx) throw new Error("useQuest must be used inside QuestProvider");
  return ctx;
}
