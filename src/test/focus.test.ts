import { describe, expect, it } from "vitest";

import {
  breakAfter,
  defaultFocus,
  elapsedMs,
  focusXp,
  formatTimer,
  parseTimer,
  pauseTimer,
  phaseComplete,
  remainingMs,
  resumeTimer,
  startTimer,
  suggestedBlockStatus,
  withoutFocusTag,
  type FocusSession,
} from "@/lib/focus";
import { DEFAULT_STATE, blocksForDay, parseState, setBlockStatus, totalXp, weekMinutes, type QuestState } from "@/lib/quest";

const NOW = Date.parse("2026-12-08T08:30:00.000Z");
const DAY = "2026-12-08";

function session(seconds: number, patch: Partial<FocusSession> = {}): FocusSession {
  return { id: "focus-1", tagId: "law", startedAt: NOW, seconds, mode: "pomodoro", completed: false, ...patch };
}

describe("Focus presets", () => {
  it("keeps the requested subject, Project and Reading defaults", () => {
    const focus = defaultFocus();
    expect(focus.tags.filter((tag) => ["law", "kdoe408", "kdoe402", "kdoe305"].includes(tag.id)).map((tag) => [tag.focus, tag.shortBreak, tag.longBreak, tag.mode])).toEqual([
      [25, 5, 15, "pomodoro"], [25, 5, 15, "pomodoro"], [25, 5, 15, "pomodoro"], [25, 5, 15, "pomodoro"],
    ]);
    expect(focus.tags.find((tag) => tag.id === "project")).toMatchObject({ focus: 45, shortBreak: 10, longBreak: 20, mode: "pomodoro" });
    expect(focus.tags.find((tag) => tag.id === "reading")?.mode).toBe("stopwatch");
    expect(focus.autoBreak).toBe(true);
    expect(focus.autoFocus).toBe(false);
  });

  it("loads older quest saves with the default Focus setup", () => {
    expect(parseState(JSON.stringify({ version: 2, log: {} })).focus).toEqual(defaultFocus());
  });
});

describe("Focus preset deletion", () => {
  it("selects another preset and preserves every past session", () => {
    const focus = { ...defaultFocus(), selectedTag: "kdoe408", sessions: [session(1500)] };
    const next = withoutFocusTag(focus, "kdoe408");
    expect(next.tags.some((tag) => tag.id === "kdoe408")).toBe(false);
    expect(next.selectedTag).toBe("law");
    expect(next.sessions).toEqual(focus.sessions);
  });

  it("keeps the last remaining preset available for the timer", () => {
    const focus = { ...defaultFocus(), tags: [defaultFocus().tags[0]!], selectedTag: "law" };
    expect(withoutFocusTag(focus, "law")).toBe(focus);
  });
});

describe("accurate timer timestamps", () => {
  it("computes a Pomodoro from its end timestamp rather than counting ticks", () => {
    const timer = startTimer({ now: NOW, mode: "pomodoro", tagId: "law", durationMinutes: 25 });
    expect(timer.endAt).toBe(NOW + 25 * 60_000);
    expect(remainingMs(timer, NOW + 10_000)).toBe(25 * 60_000 - 10_000);
    expect(phaseComplete(timer, timer.endAt!)).toBe(true);
  });

  it("survives a serialized refresh and resumes a pause accurately", () => {
    const timer = startTimer({ now: NOW, mode: "pomodoro", tagId: "law", durationMinutes: 25 });
    const paused = pauseTimer(timer, NOW + 60_000);
    const restored = parseTimer(JSON.stringify(paused));
    expect(restored && elapsedMs(restored, NOW + 600_000)).toBe(60_000);
    const resumed = resumeTimer(paused, NOW + 600_000);
    expect(resumed.endAt).toBe(NOW + 600_000 + 24 * 60_000);
  });

  it("counts a Stopwatch up without a time limit", () => {
    const timer = startTimer({ now: NOW, mode: "stopwatch", tagId: "reading", durationMinutes: 25 });
    expect(remainingMs(timer, NOW + 2 * 60 * 60_000)).toBe(Number.POSITIVE_INFINITY);
    expect(elapsedMs(timer, NOW + 2 * 60 * 60_000)).toBe(2 * 60 * 60_000);
    expect(formatTimer(elapsedMs(timer, NOW + 2 * 60 * 60_000))).toBe("02:00:00");
  });
});

describe("Focus rewards and gentle suggestions", () => {
  it("earns exactly 5 XP for a full 25-minute session", () => {
    expect(focusXp([session(25 * 60)])).toBe(5);
    const state = { ...DEFAULT_STATE, focus: { ...DEFAULT_STATE.focus, sessions: [session(25 * 60)] } };
    expect(totalXp(state)).toBe(5);
  });

  it("accumulates small sessions toward one XP per five focused minutes", () => {
    expect(focusXp([session(150), session(150, { id: "focus-2" })])).toBe(1);
  });

  it("offers a long break after every fourth completed focus", () => {
    expect([1, 3, 4, 5, 8].map(breakAfter)).toEqual(["shortBreak", "shortBreak", "longBreak", "shortBreak", "longBreak"]);
  });

  it("suggests done at planned minutes and partial below them without changing the block", () => {
    const target = { kind: "block" as const, id: "study", day: DAY, title: "Contracts", plannedMinutes: 60, blockType: "study" as const };
    const state = { ...DEFAULT_STATE, focus: { ...DEFAULT_STATE.focus, sessions: [session(60 * 60, { target })] } };
    expect(suggestedBlockStatus(session(60 * 60, { target }))).toBe("done");
    expect(suggestedBlockStatus(session(59 * 60, { target }))).toBe("partial");
    expect(state.log[DAY]).toBeUndefined();
  });
});

describe("Dashboard Focus minutes", () => {
  const withBlocks = (): QuestState => {
    let state = structuredClone(DEFAULT_STATE);
    const blocks = blocksForDay(state, DAY);
    const law = blocks.find((block) => block.type === "study" && block.start === "08:30");
    const project = blocks.find((block) => block.type === "project");
    if (!law || !project) throw new Error("Schedule blocks missing");
    state = setBlockStatus(state, DAY, law, "done");
    state = setBlockStatus(state, DAY, project, "done");
    return state;
  };

  it("uses actual linked minutes instead of adding them to planned done minutes", () => {
    const state = withBlocks();
    const law = blocksForDay(state, DAY).find((block) => block.type === "study" && block.start === "08:30")!;
    state.focus.sessions = [session(20 * 60, { target: { kind: "block", id: law.id, day: DAY, title: law.title, plannedMinutes: 60, blockType: "study" } })];
    expect(weekMinutes(state, DAY).find((item) => item.day === DAY)).toEqual({ day: DAY, study: 20, project: 120 });
  });

  it("classifies unlinked Project sessions as real project minutes", () => {
    const state = structuredClone(DEFAULT_STATE);
    state.focus.sessions = [session(45 * 60, { tagId: "project" })];
    expect(weekMinutes(state, DAY).find((item) => item.day === DAY)).toEqual({ day: DAY, study: 0, project: 45 });
  });
});
