import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Coffee,
  BicepsFlexed,
  Trash2,
  Heart,
  Laugh,
  ListChecks,
  Meh,
  Moon,
  Smile,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import {
  BlockStatusButton,
  IconTile,
  Loading,
  Panel,
  PixelBurst,
  PixelPlant,
  TYPE_VIEW,
  XpBar,
} from "@/components/quest/parts";
import { AddActivity, BlockTitle, RewardPanel, TodoPanel } from "@/components/quest/today-extras";
import { DAY_NOTES } from "@/data/schedule";
import { useQuest } from "@/hooks/use-quest";
import {
  EXAMS,
  HABITS,
  MOODS,
  addDays,
  blocksForDay,
  dayOf,
  daysUntil,
  isExtraBlock,
  isTickable,
  keyToDate,
  levelInfo,
  totalXp,
  type HabitStatus,
  type Mood,
} from "@/lib/quest";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { d?: string } => {
    const d = search["d"];
    return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? { d } : {};
  },
  head: () => ({
    meta: [
      { title: "Today | Beo's Daily Space" },
      {
        name: "description",
        content: "Your time blocks, habits, mood and exam countdowns for today. Earn XP and grow your plant.",
      },
      { property: "og:title", content: "Today | Beo's Daily Space" },
      {
        property: "og:description",
        content: "Your time blocks, habits, mood and exam countdowns for today. Earn XP and grow your plant.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const MOOD_VIEW: Record<Mood, { label: string; Icon: LucideIcon; bg: string }> = {
  happy: { label: "Happy", Icon: Laugh, bg: "bg-butter" },
  okay: { label: "Okay", Icon: Smile, bg: "bg-mint" },
  cozy: { label: "Cozy", Icon: Coffee, bg: "bg-pink" },
  tired: { label: "Tired", Icon: Moon, bg: "bg-lavender" },
  sparkly: { label: "Sparkly", Icon: Sparkles, bg: "bg-butter" },
  meh: { label: "Meh", Icon: Meh, bg: "bg-mint" },
};

const HABIT_ICON: Record<string, LucideIcon> = { Moon, BicepsFlexed, BookOpen, ListChecks };

const HABIT_VIEW: Record<HabitStatus, { name: string; bg: string }> = {
  none: { name: "Empty", bg: "bg-card" },
  tiny: { name: "Done", bg: "bg-mint" },
  full: { name: "Done", bg: "bg-mint" },
};

function greeting(hour: number): string {
  if (hour < 5) return "Hello, night owl";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function examNote(days: number): string {
  if (days > 1) return `${days} days left`;
  if (days === 1) return "1 day left";
  if (days === 0) return "Today! You've got this";
  return "All done. Well played!";
}

function HabitButton({
  title,
  icon,
  status,
  disabled,
  onCycle,
}: {
  title: string;
  icon: string;
  status: HabitStatus;
  disabled: boolean;
  onCycle: () => void;
}) {
  const [burst, setBurst] = useState(0);
  const Icon = HABIT_ICON[icon] ?? Heart;
  const view = HABIT_VIEW[status];
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${title}: ${view.name}`}
      onClick={() => {
        onCycle();
        if (status === "none") setBurst((n) => n + 1);
      }}
      className={cn(
        "chunky pressable gloss relative flex min-h-40 flex-col items-center justify-center gap-2 p-3 text-center disabled:cursor-default disabled:opacity-60",
        view.bg,
      )}
    >
      {burst > 0 ? <PixelBurst key={burst} /> : null}
      <span key={`${status}-${burst}`} className={cn("grid place-items-center", burst > 0 && "pixel-bounce")}>
        <Icon aria-hidden className="size-9" strokeWidth={2.5} />
      </span>
      <span className="leading-tight">{title}</span>
      <span
        aria-hidden
        className={cn("size-5 border-[3px] border-foreground", status !== "none" ? "bg-pink" : "bg-card")}
      />
      <span className="font-display text-[8px] leading-relaxed">
        {status === "none" ? "TAP TO TICK" : "DONE! +6 XP"}
      </span>
    </button>
  );
}

function Index() {
  const { state, loaded, today, cycleBlock, cycleHabit, pickMood, toggleRough, removeActivity } = useQuest();
  const { d } = Route.useSearch();
  const [clock, setClock] = useState<{ hour: number; hhmm: string } | null>(null);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      setClock({ hour: now.getHours(), hhmm });
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!loaded || !today || !clock) return <Loading />;

  const day = d ?? today;
  const isToday = day === today;
  const ahead = day > today;
  const log = dayOf(state, day);
  const blocks = blocksForDay(state, day);
  const level = levelInfo(totalXp(state));
  const date = keyToDate(day);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Greeting, level and XP */}
      <section className="chunky bg-card p-4 sm:p-5 lg:col-span-2">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <div className="chunky gloss bob grid size-20 shrink-0 place-items-center bg-butter sm:size-24">
            <PixelPlant level={level.level} className="size-14 sm:size-16" />
          </div>
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold leading-snug tracking-normal sm:text-2xl">{greeting(clock.hour)}!</h1>
            <p className="mt-2">
              Level {level.level}: <span className="font-display text-[10px]">{level.name}</span>
            </p>
            <p className="text-muted-foreground">
              {level.nextName
                ? `${level.needed - level.into} XP until you grow into a ${level.nextName}`
                : "Fully bloomed. Every XP now is pure sparkle."}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <XpBar value={level.into} max={level.needed} label="XP to next level" />
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-muted-foreground">
            <span>{level.nextName ? `${level.into} / ${level.needed} XP` : "Max level"}</span>
            <span>{totalXp(state)} XP total</span>
          </div>
        </div>
      </section>

      {/* Date navigator */}
      <section className="chunky grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 bg-card p-3 lg:col-span-2">
        <Link
          to="/"
          search={addDays(day, -1) === today ? {} : { d: addDays(day, -1) }}
          aria-label="Previous day"
          className="chunky-sm pressable gloss grid size-12 place-items-center bg-lavender"
        >
          <ChevronLeft aria-hidden className="size-6" strokeWidth={3.5} />
        </Link>
        <div className="min-w-0 text-center">
          <p className="font-display text-xs leading-relaxed sm:text-sm">
            {date.toLocaleDateString("en-US", { weekday: "long" })}
          </p>
          <p>
            {date.toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })}
            {isToday ? " · today" : null}
          </p>
          {DAY_NOTES[day] ? (
            <p className="mx-auto mt-1 w-fit -rotate-1 rounded-md border-2 border-foreground bg-butter px-2 font-display text-[8px] leading-5 uppercase">
              {DAY_NOTES[day]}
            </p>
          ) : null}
          {isToday ? null : (
            <Link to="/" search={{}} className="underline decoration-dotted underline-offset-2">
              back to today
            </Link>
          )}
        </div>
        <Link
          to="/"
          search={addDays(day, 1) === today ? {} : { d: addDays(day, 1) }}
          aria-label="Next day"
          className="chunky-sm pressable gloss grid size-12 place-items-center bg-lavender"
        >
          <ChevronRight aria-hidden className="size-6" strokeWidth={3.5} />
        </Link>
      </section>

      {/* Exam countdown chips */}
      <ul aria-label="Exam countdowns" className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-4">
        {EXAMS.map((exam) => {
          const left = daysUntil(today, exam.date);
          return (
            <li key={exam.code} className="chunky-sm gloss min-w-0 bg-blush p-3">
              <p className="truncate font-display text-[10px] leading-none">{exam.code}</p>
              <p className="mt-2 font-display text-base leading-none sm:text-lg">
                {left >= 0 ? left : "\u2605"}
              </p>
              <p className="mt-1.5 leading-tight">{examNote(left)}</p>
              <p className="text-base text-foreground/75">
                {keyToDate(exam.date).toLocaleDateString("en-US", { day: "numeric", month: "short" })} at{" "}
                {exam.time}
              </p>
            </li>
          );
        })}
      </ul>

      {/* Mood and rough day */}
      <Panel title="Check-in" color="butter" className="lg:col-span-2">
        {ahead ? (
          <p className="mb-3 rounded-xl border-[3px] border-foreground bg-lavender px-3 py-2">
            This day is still ahead. Take a peek at the plan, then come back when it arrives!
          </p>
        ) : null}
        <p className="mb-2">How are you feeling?</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {MOODS.map((mood) => {
            const view = MOOD_VIEW[mood];
            const on = log.mood === mood;
            return (
              <button
                key={mood}
                type="button"
                disabled={ahead}
                aria-pressed={on}
                onClick={() => pickMood(day, mood)}
                className={cn(
                  "chunky-sm pressable flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 disabled:cursor-default disabled:opacity-60",
                  on ? cn(view.bg, "gloss") : "bg-card",
                )}
              >
                <view.Icon aria-hidden className={cn("size-6", on && "pop-in")} strokeWidth={2.5} />
                <span className="leading-none">{view.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-[3px] border-dashed border-foreground/30 p-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2">
              <CloudSun aria-hidden className="size-5 shrink-0" strokeWidth={2.5} />
              Rough day
            </p>
            <p className="text-base text-muted-foreground">
              Lowers the bar: 1 study block and 1 habit is a complete day.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(log.rough)}
            aria-label="Rough day"
            disabled={ahead}
            onClick={() => toggleRough(day)}
            className={cn(
              "pressable relative h-10 w-20 shrink-0 rounded-full border-[3px] border-foreground shadow-(--shadow-chunky-sm) disabled:cursor-default disabled:opacity-60",
              log.rough ? "bg-pink" : "bg-card",
            )}
          >
            <span
              className={cn(
                "absolute top-1 left-1 size-6 rounded-full border-[3px] border-foreground bg-butter transition-transform",
                log.rough && "translate-x-10",
              )}
            />
          </button>
        </div>
        {log.rough ? (
          <p role="status" className="mt-3 rounded-xl border-[3px] border-foreground bg-pink/60 px-3 py-2">
            Rough days happen, and you still showed up. One study block and one habit is plenty
            today. Be gentle with yourself.
          </p>
        ) : null}
      </Panel>

      {/* Timeline */}
      <Panel
        title="Timeline"
        color="lavender"
        className="lg:col-span-2"
      >
        {blocks.length === 0 ? (
          <div className="p-3 text-center">
            <p className="font-display text-[11px] leading-relaxed">No schedule for this day</p>
            <p className="mt-1 text-muted-foreground">
              Nothing planned here. Enjoy the breathing room, or add a little to-do if you feel like it.
            </p>
          </div>
        ) : (
          <ol className="relative grid gap-2 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:w-[3px] before:bg-foreground/25">
            {blocks.map((b) => {
              const view = TYPE_VIEW[b.type];
              const status = log.blocks[b.id]?.status ?? "none";
              const now = isToday && b.end !== "" && clock.hhmm >= b.start && clock.hhmm < b.end;
              return (
                <li key={b.id} className="relative pl-7">
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-1/2 left-0 size-[17px] -translate-y-1/2 rounded-full border-[3px] border-foreground",
                      status === "done" ? "bg-mint" : now ? "bg-pink" : "bg-card",
                    )}
                  />
                  <div
                    className={cn(
                      "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-[3px] border-dashed border-foreground/25 bg-card p-2 transition-colors",
                      status === "done" && "border-solid border-foreground/40 bg-mint/45",
                      status === "partial" && "bg-lavender/35",
                      status === "progress" && "bg-pink/25",
                      now && status === "none" && "border-solid border-foreground bg-butter/50",
                    )}
                  >
                    <IconTile Icon={view.Icon} color={view.color} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 text-base text-muted-foreground">
                        <span>{b.end ? `${b.start} - ${b.end}` : `${b.start} start`}</span>
                        <span>{view.label}</span>
                        {now ? (
                          <span className="rounded-full border-2 border-foreground bg-pink px-2 font-display text-[8px] leading-4 text-foreground">
                            NOW
                          </span>
                        ) : null}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <div className="min-w-0 flex-1">
                          <BlockTitle id={b.id} title={b.title} />
                        </div>
                        {isExtraBlock(b.id) ? (
                          <button
                            type="button"
                            aria-label={`Remove ${b.title}`}
                            onClick={() => {
                              if (window.confirm(`Remove "${b.title}" from this day?`)) removeActivity(day, b.id);
                            }}
                            className="chunky-sm pressable grid size-9 shrink-0 place-items-center bg-card"
                          >
                            <Trash2 aria-hidden className="size-4" strokeWidth={3} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {isTickable(b.type) ? (
                      <BlockStatusButton
                        status={status}
                        title={b.title}
                        disabled={ahead}
                        onClick={() => cycleBlock(day, b)}
                      />
                    ) : (
                      <span className="rounded-full border-[3px] border-dashed border-foreground/40 px-2 py-1.5 font-display text-[8px] leading-none">
                        {b.type === "exam" ? "GOOD LUCK" : "JUST GO"}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <AddActivity key={`add-${day}`} day={day} />
      </Panel>

      {/* Habits */}
      <Panel title="Habits" color="mint" aside={<span>6 XP each</span>} className="lg:self-start">
        <div className="grid grid-cols-2 gap-3">
          {HABITS.map((h) => (
            <HabitButton
              key={h.id}
              title={h.title}
              icon={h.icon}
              status={log.habits[h.id] ?? "none"}
              disabled={ahead}
              onCycle={() => cycleHabit(day, h.id)}
            />
          ))}
        </div>
      </Panel>

      <TodoPanel key={`todo-${day}`} day={day} log={log} disabled={ahead} />

      <RewardPanel key={`reward-${day}`} day={day} log={log} blocks={blocks} disabled={ahead} />
    </div>
  );
}
