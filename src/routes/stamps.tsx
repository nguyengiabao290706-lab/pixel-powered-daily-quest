import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Leaf, Smile, Star } from "lucide-react";

import { COLOR_BG, Loading, PageTitle, Panel, type Color } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import { GRACE_TOKENS_PER_WEEK, dateKey, streakInfo } from "@/lib/quest";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/stamps")({
  validateSearch: (search: Record<string, unknown>): { m?: string } => {
    const m = search["m"];
    return typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? { m } : {};
  },
  head: () => ({
    meta: [
      { title: "Stamp Book | Beo's Daily Space" },
      { name: "description", content: "Collect a stamp for every good day and watch your soft streak grow." },
      { property: "og:title", content: "Stamp Book | Beo's Daily Space" },
      { property: "og:description", content: "Collect a stamp for every good day and watch your soft streak grow." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StampBook,
});

function Stat({ label, value, color }: { label: string; value: string; color: Color }) {
  return (
    <div className={cn("chunky-sm gloss min-w-0 px-1 py-3 text-center", COLOR_BG[color])}>
      <p className="font-display text-lg leading-none sm:text-xl">{value}</p>
      <p className="mt-2 leading-none">{label}</p>
    </div>
  );
}

const monthKey = (y: number, m: number) => {
  const d = new Date(y, m, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function StampBook() {
  const { state, loaded, today } = useQuest();
  const { m } = Route.useSearch();
  if (!loaded || !today) return <Loading />;

  const thisMonth = today.slice(0, 7);
  const month = m ?? thisMonth;
  const [year, mon] = month.split("-").map(Number);
  const y = year ?? 2026;
  const mIndex = (mon ?? 1) - 1;
  const first = new Date(y, mIndex, 1, 12);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(y, mIndex + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => dateKey(new Date(y, mIndex, i + 1, 12))),
  ];
  const streak = streakInfo(state.log, today);
  const prev = monthKey(y, mIndex - 1);
  const next = monthKey(y, mIndex + 1);

  return (
    <>
      <PageTitle title="Stamp Book" sub="Every good day earns a stamp. Stamps are yours to keep forever." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <Panel
          title={first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
          color="butter"
          aside={
            <div className="flex gap-2">
              <Link
                to="/stamps"
                search={prev === thisMonth ? {} : { m: prev }}
                aria-label="Previous month"
                className="pressable grid size-8 place-items-center rounded-lg border-[3px] border-foreground bg-card"
              >
                <ChevronLeft aria-hidden className="size-4" strokeWidth={3.5} />
              </Link>
              <Link
                to="/stamps"
                search={next === thisMonth ? {} : { m: next }}
                aria-label="Next month"
                className="pressable grid size-8 place-items-center rounded-lg border-[3px] border-foreground bg-card"
              >
                <ChevronRight aria-hidden className="size-4" strokeWidth={3.5} />
              </Link>
            </div>
          }
        >
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => (
              <span key={w} className="pb-1 text-center font-display text-[8px] leading-relaxed">
                {w}
              </span>
            ))}
            {cells.map((day, i) => {
              if (!day) return <span key={`blank-${i}`} />;
              const stamp = state.log[day]?.stamp;
              const num = Number(day.slice(8));
              return (
                <div
                  key={day}
                  aria-label={`${num}: ${stamp === "gold" ? "gold star" : stamp === "sticker" ? "sticker" : "open"}`}
                  className={cn(
                    "relative grid aspect-square place-items-center rounded-xl border-[3px] bg-card",
                    day === today ? "border-foreground shadow-(--shadow-chunky-sm)" : "border-foreground/15",
                  )}
                >
                  <span className="absolute top-0.5 left-1 text-sm leading-none text-muted-foreground">
                    {num}
                  </span>
                  {stamp === "gold" ? (
                    <Star
                      aria-hidden
                      className="pop-in mt-2 size-7 rotate-6 fill-butter sm:size-9"
                      strokeWidth={2.5}
                    />
                  ) : stamp === "sticker" ? (
                    <span
                      aria-hidden
                      className="pop-in gloss mt-2 grid size-6 -rotate-12 place-items-center rounded-full border-[3px] border-foreground bg-pink sm:size-8"
                    >
                      <Smile className="size-3.5 sm:size-5" strokeWidth={2.5} />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-4 grid gap-1 text-base text-muted-foreground">
            <p className="flex items-center gap-2">
              <span aria-hidden className="grid size-5 place-items-center rounded-full border-2 border-foreground bg-pink" />
              Sticker: at least one study block and one habit done.
            </p>
            <p className="flex items-center gap-2">
              <Star aria-hidden className="size-5 shrink-0 fill-butter text-foreground" strokeWidth={2.5} />
              Gold star: a fully completed day.
            </p>
          </div>
        </Panel>

        <Panel title="Soft Streak" color="pink">
          {streak.welcomeBack ? (
            <p role="status" className="mb-3 rounded-xl border-[3px] border-foreground bg-mint px-3 py-2">
              Welcome back! It's so good to see you. All your stamps waited right here for you.
            </p>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Current" value={String(streak.current)} color="butter" />
            <Stat label="Best" value={String(streak.best)} color="lavender" />
            <Stat label="Stamps" value={String(streak.totalStamps)} color="mint" />
          </div>
          <div className="mt-4 rounded-2xl border-[3px] border-dashed border-foreground/30 p-3">
            <div className="flex items-center justify-between gap-3">
              <p>Grace tokens this week</p>
              <div
                className="flex gap-2"
                role="img"
                aria-label={`${streak.tokensLeft} of ${GRACE_TOKENS_PER_WEEK} grace tokens left`}
              >
                {Array.from({ length: GRACE_TOKENS_PER_WEEK }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "grid size-10 place-items-center rounded-full border-[3px]",
                      i < streak.tokensLeft
                        ? "gloss border-foreground bg-mint shadow-(--shadow-chunky-sm)"
                        : "border-dashed border-foreground/30",
                    )}
                  >
                    {i < streak.tokensLeft ? <Leaf aria-hidden className="size-5" strokeWidth={2.5} /> : null}
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-2 text-base text-muted-foreground">
              You get 2 every Monday. A token is used for you on a day off, so your streak keeps
              going while you rest.
            </p>
          </div>
          <p className="mt-3 text-base text-muted-foreground">
            Your total stamps never reset, no matter what.
          </p>
        </Panel>
      </div>
    </>
  );
}
