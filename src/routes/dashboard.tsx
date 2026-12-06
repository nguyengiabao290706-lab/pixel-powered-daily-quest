import { createFileRoute } from "@tanstack/react-router";
import { BicepsFlexed, BookOpen, Heart, ListChecks, Moon, Star, type LucideIcon } from "lucide-react";

import { Loading, PageTitle, Panel, PixelPlant, XpBar, type Color } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import {
  HABITS,
  dayOf,
  keyToDate,
  levelInfo,
  subjectProgress,
  totalXp,
  weekDays,
  weekMinutes,
} from "@/lib/quest";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | Beo's Daily Space" },
      { name: "description", content: "This week's study and project minutes, subject progress, habits, XP and level." },
      { property: "og:title", content: "Dashboard | Beo's Daily Space" },
      { property: "og:description", content: "This week's study and project minutes, subject progress, habits, XP and level." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const HABIT_ICON: Record<string, LucideIcon> = { Moon, BicepsFlexed, BookOpen, ListChecks };
const SUBJECT_COLORS: Color[] = ["pink", "mint", "butter", "lavender"];
const short = (day: string) => keyToDate(day).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2);

function Bar({ value, max, bg, label }: { value: number; max: number; bg: string; label: string }) {
  return (
    <div className="relative flex h-full w-full max-w-7 items-end" title={`${label}: ${value} min`}>
      <div
        className={cn("gloss relative w-full rounded-t-md border-[3px] border-b-0 border-foreground", bg, value === 0 && "hidden")}
        style={{ height: `${Math.max(6, (value / max) * 100)}%` }}
      >
        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-sm leading-none">{value}</span>
      </div>
    </div>
  );
}

function Dashboard() {
  const { state, loaded, today } = useQuest();
  if (!loaded || !today) return <Loading />;

  const xp = totalXp(state);
  const level = levelInfo(xp);
  const minutes = weekMinutes(state, today);
  const max = Math.max(60, ...minutes.flatMap((m) => [m.study, m.project]));
  const studyTotal = minutes.reduce((n, m) => n + m.study, 0);
  const projectTotal = minutes.reduce((n, m) => n + m.project, 0);
  const subjects = subjectProgress(state, today);
  const days = weekDays(today);

  return (
    <>
      <PageTitle title="Dashboard" sub="Your week at a glance, Monday to Sunday. Every bit you do shows up here." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="XP and Level" color="pink" className="lg:col-span-2">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <div className="chunky gloss grid size-20 place-items-center bg-butter">
              <PixelPlant level={level.level} className="size-14" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-xs leading-relaxed">{level.name}</p>
              <p>Level {level.level}</p>
              <p className="font-display text-base leading-relaxed">{xp} XP</p>
            </div>
          </div>
          <div className="mt-3">
            <XpBar value={level.into} max={level.needed} label="XP to next level" />
            <p className="mt-1.5 text-muted-foreground">
              {level.nextName
                ? `${level.needed - level.into} XP until ${level.nextName}`
                : "Fully bloomed. Beautiful!"}
            </p>
          </div>
        </Panel>

        <Panel title="Minutes This Week" color="mint" className="lg:col-span-2">
          <div className="grid h-48 grid-cols-7 gap-1 border-b-[3px] border-foreground pt-6 sm:gap-2">
            {minutes.map((m) => (
              <div
                key={m.day}
                className={cn(
                  "flex h-full items-end justify-center gap-0.5 rounded-t-lg px-0.5 sm:gap-1",
                  m.day === today && "bg-butter/60",
                )}
              >
                <Bar value={m.study} max={max} bg="bg-pink" label="Study" />
                <Bar value={m.project} max={max} bg="bg-mint" label="Project" />
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1 text-center sm:gap-2">
            {minutes.map((m) => (
              <span key={m.day} className="font-display text-[8px] leading-relaxed">
                {short(m.day)}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            <span className="flex items-center gap-2">
              <span aria-hidden className="size-4 border-[3px] border-foreground bg-pink" />
              Study: {studyTotal} min
            </span>
            <span className="flex items-center gap-2">
              <span aria-hidden className="size-4 border-[3px] border-foreground bg-mint" />
              Project: {projectTotal} min
            </span>
          </div>
          <p className="mt-1 text-base text-muted-foreground">
            Focus sessions use real minutes. Done blocks without a timer count their planned minutes.
          </p>
        </Panel>

        <Panel title="Subjects" color="lavender" aside={<span>this week</span>}>
          <ul className="grid gap-3">
            {subjects.map((s, i) => (
              <li key={s.subject}>
                <div className="mb-1 flex justify-between gap-3">
                  <span className="font-display text-[10px] leading-relaxed">{s.subject}</span>
                  <span>
                    {s.done} of {s.planned} study blocks
                  </span>
                </div>
                <XpBar
                  value={s.done}
                  max={Math.max(s.planned, s.done, 1)}
                  label={`${s.subject} study blocks`}
                  color={SUBJECT_COLORS[i % 4] ?? "pink"}
                />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Habit Grid" color="butter" aside={<span>this week</span>}>
          <div className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] items-center gap-1.5 sm:gap-2">
            <span />
            {days.map((day) => (
              <span key={day} className="text-center font-display text-[8px] leading-relaxed">
                {short(day)}
              </span>
            ))}
            {HABITS.map((h) => {
              const Icon = HABIT_ICON[h.icon] ?? Heart;
              return (
                <div key={h.id} className="contents" role="group" aria-label={h.title}>
                  <span title={h.title} className="chunky-sm gloss grid size-9 place-items-center bg-mint">
                    <Icon aria-hidden className="size-4" strokeWidth={2.5} />
                  </span>
                  {days.map((day) => {
                    const status = dayOf(state, day).habits[h.id];
                    return (
                      <span
                        key={day}
                        aria-label={`${h.title}, ${keyToDate(day).toLocaleDateString("en-US", { weekday: "long" })}: ${status === "full" ? "full" : status === "tiny" ? "tiny version" : "open"}`}
                        className={cn(
                          "grid aspect-square place-items-center rounded-lg border-[3px]",
                          status === "full" && "gloss border-foreground bg-mint",
                          status === "tiny" && "gloss border-foreground bg-butter",
                          !status && "border-dashed border-foreground/20",
                        )}
                      >
                        {status === "full" ? (
                          <Star aria-hidden className="size-4 fill-pink" strokeWidth={2.5} />
                        ) : status === "tiny" ? (
                          <span aria-hidden className="size-2 bg-foreground" />
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </>
  );
}
