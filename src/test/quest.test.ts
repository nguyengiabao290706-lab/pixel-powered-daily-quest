import { describe, expect, it } from "vitest";

import {
  addExtraBlock,
  removeExtraBlock,
  addTodo,
  dayProgress,
  renameBlock,
  moveTodoToTomorrow,
  updateTodo,
  DEFAULT_STATE,
  HABITS,
  blocksForDay,
  daysUntil,
  isSealed,
  isTickable,
  parseState,
  levelInfo,
  nextBlockStatus,
  nextHabitStatus,
  setBlockStatus,
  setHabitStatus,
  setRough,
  streakInfo,
  subjectProgress,
  totalXp,
  weekMinutes,
  type QuestState,
  type TimeBlock,
} from "@/lib/quest";

const DAY = "2026-12-08"; // a Tuesday in the schedule file
// b2 = KDOE408 class, b3 = 60 min Law study, b5 = 60 min KDOE408 study, b6 = 120 min project
const START: Record<string, string> = { b2: "12:15", b3: "08:30", b5: "09:40", b6: "15:45" };
const block = (id: string): TimeBlock => {
  const b = blocksForDay(DEFAULT_STATE, DAY).find((x) => x.start === START[id]);
  if (!b) throw new Error("missing block");
  return b;
};
const stamps = (...days: string[]): QuestState["log"] =>
  Object.fromEntries(days.map((d) => [d, { blocks: {}, habits: {}, stamp: "sticker" as const }]));

describe("status cycles", () => {
  it("blocks cycle not started, in progress, partial, done", () => {
    expect(nextBlockStatus("none")).toBe("progress");
    expect(nextBlockStatus("progress")).toBe("partial");
    expect(nextBlockStatus("partial")).toBe("done");
    expect(nextBlockStatus("done")).toBe("none");
  });

  it("habits are a single tick: empty, then ticked, then empty", () => {
    expect(nextHabitStatus("none")).toBe("full");
    expect(nextHabitStatus("full")).toBe("none");
    expect(nextHabitStatus("full")).toBe("none");
  });

  it("class and exam blocks cannot be ticked", () => {
    expect(isTickable("class")).toBe(false);
    expect(isTickable("exam")).toBe(false);
    expect(isTickable("study")).toBe(true);
    expect(totalXp(setBlockStatus(DEFAULT_STATE, DAY, block("b2"), "done"))).toBe(0);
  });
});

describe("XP and levels", () => {
  it("gives 10 for done, 5 for partial, 6 for a full habit, 3 for tiny", () => {
    let s = setBlockStatus(DEFAULT_STATE, DAY, block("b3"), "done");
    s = setBlockStatus(s, DAY, block("b5"), "partial");
    s = setBlockStatus(s, DAY, block("b6"), "progress");
    s = setHabitStatus(s, DAY, "read", "full");
    s = setHabitStatus(s, DAY, "move", "tiny");
    expect(totalXp(s)).toBe(24);
    s = setBlockStatus(s, DAY, block("b3"), "none");
    expect(totalXp(s)).toBe(14);
  });

  it("names levels Seed to Blooming Flower", () => {
    expect(levelInfo(0).name).toBe("Seed");
    expect(levelInfo(100).name).toBe("Sprout");
    expect(levelInfo(300).name).toBe("Seedling");
    expect(levelInfo(600).name).toBe("Little Plant");
    expect(levelInfo(5000)).toMatchObject({ name: "Blooming Flower", level: 5, nextName: null });
  });
});

describe("stamps", () => {
  it("needs one study block and one habit for a sticker", () => {
    let s = setBlockStatus(DEFAULT_STATE, DAY, block("b3"), "done");
    expect(s.log[DAY]?.stamp).toBeUndefined();
    s = setHabitStatus(s, DAY, "read", "tiny");
    expect(s.log[DAY]?.stamp).toBe("sticker");
    s = setBlockStatus(s, DAY, block("b3"), "partial");
    expect(s.log[DAY]?.stamp).toBeUndefined();
  });

  it("gives a gold star for a fully completed day", () => {
    let s: QuestState = DEFAULT_STATE;
    for (const b of blocksForDay(s, DAY)) s = setBlockStatus(s, DAY, b, "done");
    for (const h of HABITS) s = setHabitStatus(s, DAY, h.id, "full");
    expect(s.log[DAY]?.stamp).toBe("gold");
  });

  it("counts a rough day with one study block and one habit", () => {
    let s = setBlockStatus(DEFAULT_STATE, DAY, block("b3"), "done");
    s = setHabitStatus(s, DAY, "sleep", "tiny");
    s = setRough(s, DAY, true);
    expect(s.log[DAY]?.stamp).toBe("gold");
    expect(setRough(s, DAY, false).log[DAY]?.stamp).toBe("sticker");
  });
});

describe("soft streak with grace tokens", () => {
  // 2026-11-30 is a Monday.
  it("uses a grace token on a missed day so the streak carries on", () => {
    const info = streakInfo(stamps("2026-11-30", "2026-12-01", "2026-12-03"), "2026-12-03");
    expect(info).toMatchObject({ current: 3, best: 3, tokensLeft: 1, totalStamps: 3, welcomeBack: false });
  });

  it("allows two missed days per week", () => {
    const info = streakInfo(stamps("2026-11-30", "2026-12-03"), "2026-12-03");
    expect(info).toMatchObject({ current: 2, tokensLeft: 0 });
  });

  it("starts a new streak with a welcome back after a third missed day, keeping best and total", () => {
    const log = stamps("2026-11-30", "2026-12-01", "2026-12-05");
    expect(streakInfo(log, "2026-12-05")).toMatchObject({ current: 1, best: 2, totalStamps: 3, welcomeBack: true });
  });

  it("refills tokens every Monday and never counts today as missed", () => {
    const log = stamps("2026-12-04", "2026-12-06");
    expect(streakInfo(log, "2026-12-07")).toMatchObject({ current: 2, tokensLeft: 2 });
    expect(streakInfo(log, "2026-12-08")).toMatchObject({ current: 2, tokensLeft: 1 });
  });
});

describe("dashboard", () => {
  it("uses planned minutes for done blocks and no fallback for partial blocks", () => {
    let s = setBlockStatus(DEFAULT_STATE, DAY, block("b3"), "done"); // 60 min study
    s = setBlockStatus(s, DAY, block("b6"), "partial"); // no actual Focus session
    const tue = weekMinutes(s, DAY).find((d) => d.day === DAY);
    expect(tue).toEqual({ day: DAY, study: 60, project: 0 });
  });

  it("tracks completed study blocks out of planned per subject", () => {
    const s = setBlockStatus(DEFAULT_STATE, DAY, block("b5"), "done");
    // KDOE408 study that week: Tue 8 and Sat 12 Dec.
    expect(subjectProgress(s, DAY).find((p) => p.subject === "KDOE408")).toEqual({
      subject: "KDOE408",
      done: 1,
      planned: 2,
    });
  });
});

describe("exams", () => {
  it("counts days left and shows the exam as a block on its day", () => {
    expect(daysUntil("2026-12-05", "2026-12-22")).toBe(17);
    expect(blocksForDay(DEFAULT_STATE, "2026-12-22").some((b) => b.type === "exam" && b.start === "13:30")).toBe(true);
  });
});

describe("journal", () => {
  const letter = (openOn?: string) => ({ id: "j", kind: "future" as const, title: "", body: "", created: DAY, openOn });
  it("a future letter stays sealed until its open-on day", () => {
    expect(isSealed(letter("2026-12-10"), "2026-12-09")).toBe(true);
    expect(isSealed(letter("2026-12-10"), "2026-12-10")).toBe(false);
    expect(isSealed(letter(), "2026-12-01")).toBe(false);
    expect(isSealed({ ...letter("2026-12-10"), kind: "daily" }, "2026-12-01")).toBe(false);
  });
  it("older saves without a journal still load", () => {
    const old = JSON.stringify({ version: 2, blocks: [], log: {} });
    expect(parseState(old).journal).toEqual([]);
  });
});

describe("to-dos and reward", () => {
  const tickAll = (s: QuestState) => {
    let next = s;
    for (const b of blocksForDay(s, DAY)) next = setBlockStatus(next, DAY, b, "partial");
    for (const h of HABITS) next = setHabitStatus(next, DAY, h.id, "tiny");
    return next;
  };
  it("checking a to-do gives 3 XP", () => {
    const s = addTodo(DEFAULT_STATE, DAY, "t1", "Buy pens");
    expect(totalXp(updateTodo(s, DAY, "t1", { done: true })) - totalXp(s)).toBe(3);
  });
  it("moving to tomorrow marks it carried over", () => {
    const s = moveTodoToTomorrow(addTodo(DEFAULT_STATE, DAY, "t1", "Read"), DAY, "t1");
    expect(s.log[DAY]?.todos).toEqual([]);
    expect(s.log["2026-12-09"]?.todos?.[0]).toMatchObject({ text: "Read", carried: true, done: false });
  });
  it("without to-dos, partial blocks and tiny habits complete the day with 20 XP and gold", () => {
    const s = tickAll(DEFAULT_STATE);
    expect(dayProgress(s.log[DAY]!, blocksForDay(s, DAY)).complete).toBe(true);
    expect(s.log[DAY]?.stamp).toBe("gold");
    const xpFromTicks = blocksForDay(s, DAY).filter((b) => isTickable(b.type)).length * 5 + HABITS.length * 3;
    expect(totalXp(s)).toBe(xpFromTicks + 20);
  });
  it("an unchecked to-do keeps the reward locked", () => {
    const s = addTodo(tickAll(DEFAULT_STATE), DAY, "t1", "Email");
    expect(s.log[DAY]?.complete).toBeUndefined();
    expect(updateTodo(s, DAY, "t1", { done: true }).log[DAY]?.complete).toBe(true);
  });
});

describe("schedule file", () => {
  it("days without a plan are empty, including 4 and 5 Dec", () => {
    expect(blocksForDay(DEFAULT_STATE, "2026-12-04")).toEqual([]);
    expect(blocksForDay(DEFAULT_STATE, "2026-12-05")).toEqual([]);
  });
  it("weekly classes run only from 7 to 18 Dec", () => {
    const wed = (d: string) => blocksForDay(DEFAULT_STATE, d).filter((b) => b.type === "class").length;
    expect(wed("2026-12-09")).toBe(3);
    expect(wed("2026-12-23")).toBe(0);
  });
  it("an edited title replaces the planned one", () => {
    const id = block("b3").id;
    expect(blocksForDay(renameBlock(DEFAULT_STATE, id, "Contracts!"), DAY).find((b) => b.id === id)?.title).toBe("Contracts!");
  });
});

describe("hand-added activities", () => {
  it("adds a random activity and preserves its type and tick after reloading", () => {
    const state = addExtraBlock(DEFAULT_STATE, DAY, { title: "Something spontaneous", start: "18:00", end: "18:30", type: "random" }, "random-1");
    const activity = blocksForDay(state, DAY).find((b) => b.id === "x-random-1");
    if (!activity) throw new Error("Random activity missing from timeline");
    expect(activity.type).toBe("random");
    const saved = parseState(JSON.stringify(setBlockStatus(state, DAY, activity, "done")));
    expect(blocksForDay(saved, DAY).find((b) => b.id === activity.id)?.type).toBe("random");
    expect(saved.log[DAY]?.blocks[activity.id]).toMatchObject({ type: "random", status: "done", minutes: 30 });
  });
  it("show on that day's timeline only, and removing one drops its XP", () => {
    let s = addExtraBlock(DEFAULT_STATE, "2026-12-09", { title: "Gym", start: "18:00", end: "19:00", type: "rest" }, "1");
    const b = blocksForDay(s, "2026-12-09").find((x) => x.title === "Gym");
    expect(b).toBeTruthy();
    expect(blocksForDay(s, "2026-12-10").some((x) => x.title === "Gym")).toBe(false);
    s = setBlockStatus(s, "2026-12-09", b!, "done");
    expect(totalXp(s)).toBeGreaterThanOrEqual(10);
    s = removeExtraBlock(s, "2026-12-09", b!.id);
    expect(blocksForDay(s, "2026-12-09").some((x) => x.title === "Gym")).toBe(false);
    expect(s.log["2026-12-09"]?.blocks[b!.id]).toBeUndefined();
  });
  it("rejects an end time before the start", () => {
    const s = addExtraBlock(DEFAULT_STATE, "2026-12-09", { title: "X", start: "18:00", end: "17:00", type: "study" }, "1");
    expect(s).toBe(DEFAULT_STATE);
  });
});
