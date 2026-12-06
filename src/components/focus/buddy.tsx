import { BookOpen, Lock, MoonStar, Sparkles } from "lucide-react";

import { PixelBurst } from "@/components/quest/parts";
import { BREAK_TIPS, BUDDY_UNLOCKS, type Buddy, type FocusTimer } from "@/lib/focus";
import { cn } from "@/lib/utils";

const BUDDY_FILL: Record<Buddy, string> = {
  cat: "var(--butter)",
  bunny: "var(--lavender)",
  frog: "var(--mint)",
  duck: "var(--butter)",
  bear: "var(--cocoa)",
};

function PixelBuddy({ buddy, className }: { buddy: Buddy; className?: string }) {
  const fill = BUDDY_FILL[buddy];
  const ink = "var(--foreground)";
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden className={className}>
      <g fill={fill} stroke={ink} strokeWidth="0.65">
        <rect x="3" y="5" width="10" height="8" />
        <rect x="4" y="12" width="3" height="2" />
        <rect x="10" y="12" width="3" height="2" />
        {buddy === "cat" && <><path d="M3 5V1h1v1h3v3z" /><path d="M9 5V2h3V1h1v4z" /></>}
        {buddy === "bunny" && <><rect x="3" y="0" width="3" height="6" /><rect x="10" y="0" width="3" height="6" /></>}
        {buddy === "frog" && <><rect x="2" y="3" width="4" height="4" /><rect x="10" y="3" width="4" height="4" /></>}
        {buddy === "duck" && <><rect x="4" y="2" width="8" height="4" /><rect x="12" y="7" width="3" height="2" fill="var(--blush)" /></>}
        {buddy === "bear" && <><rect x="2" y="3" width="4" height="4" /><rect x="10" y="3" width="4" height="4" /><rect x="6" y="8" width="5" height="4" fill="var(--paper)" /></>}
      </g>
      <g fill={ink}>
        <rect x="5" y="7" width="1" height="1" />
        <rect x="10" y="7" width="1" height="1" />
        <rect x="7" y="9" width="2" height="1" />
        <rect x="7" y="10" width="1" height="1" />
        <rect x="9" y="10" width="1" height="1" />
      </g>
      <rect x="3" y="9" width="2" height="1" fill="var(--pink)" />
      <rect x="11" y="9" width="2" height="1" fill="var(--pink)" />
    </svg>
  );
}

export function BuddyPanel({
  xp,
  buddy,
  timer,
  celebration,
  completedSessions,
  onSelect,
}: {
  xp: number;
  buddy: Buddy;
  timer: FocusTimer | null;
  celebration: number;
  completedSessions: number;
  onSelect: (buddy: Buddy) => void;
}) {
  const paused = timer?.status === "paused";
  const onBreak = timer?.phase === "shortBreak" || timer?.phase === "longBreak";
  const working = timer?.phase === "focus" && timer.status === "running";
  const name = BUDDY_UNLOCKS.find((item) => item.id === buddy)?.name ?? "Mochi";
  const tip = BREAK_TIPS[completedSessions % BREAK_TIPS.length] ?? BREAK_TIPS[0];
  const speech = paused ? "Oh! Should we stretch or keep going?" : onBreak ? "Rest is part of the quest. I'll nap too." : working ? "I'm focusing with you. One pixel at a time!" : "Ready when you are. Tiny steps count!";

  return (
    <section className="chunky overflow-hidden bg-card">
      <header className="gloss flex items-center justify-between border-b-[3px] border-foreground bg-lavender px-4 py-3">
        <h2 className="font-heading text-xl font-bold">Focus buddy</h2>
        <Sparkles aria-hidden className="size-5" />
      </header>
      <div className="p-4 text-center">
        <div className="relative mx-auto w-fit">
          {celebration > 0 && <PixelBurst key={celebration} />}
          <div className={cn("chunky gloss grid size-36 place-items-center bg-mint/60", working && "buddy-type", onBreak && "bob", paused && "pixel-bounce")}>
            <PixelBuddy buddy={buddy} className="size-28" />
          </div>
          {paused && <span className="chunky-sm absolute -right-5 -top-3 grid size-9 place-items-center bg-butter font-display text-sm">?</span>}
          {onBreak && <span aria-label="Sleeping" className="absolute -right-4 top-0 font-display text-xs">Zzz</span>}
        </div>
        <p className="mt-4 font-display text-[10px]">{name}</p>
        <p role="status" className="mx-auto mt-2 max-w-xs rounded-xl border-2 border-dashed border-foreground/40 bg-folder p-3 text-lg leading-tight">{speech}</p>
        {working && <p className="mt-3 inline-flex items-center gap-2 text-base text-muted-foreground"><BookOpen className="size-4" /> {name} is reading along</p>}

        {onBreak && (
          <div className="mt-4 rounded-xl border-[3px] border-foreground bg-butter/70 p-3 text-left">
            <p className="flex items-center gap-2 font-display text-[9px] uppercase"><MoonStar className="size-4" /> Gentle break tip</p>
            <p className="mt-2 font-heading text-xl font-bold">{tip.title}</p>
            <p className="mt-1 text-base leading-snug">{tip.text}</p>
          </div>
        )}

        <div className="mt-5 text-left">
          <p className="mb-2 font-display text-[8px] uppercase">Choose your buddy</p>
          <div className="grid grid-cols-5 gap-1.5">
            {BUDDY_UNLOCKS.map((item) => {
              const unlocked = xp >= item.xp;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!unlocked}
                  aria-pressed={buddy === item.id}
                  aria-label={unlocked ? `Choose ${item.name}` : `${item.name} unlocks at ${item.xp} XP`}
                  title={unlocked ? item.name : `${item.xp} XP to unlock`}
                  onClick={() => onSelect(item.id)}
                  className={cn(
                    "relative grid min-w-0 place-items-center rounded-xl border-[3px] p-1",
                    buddy === item.id ? "border-foreground bg-pink" : "border-foreground/30 bg-card",
                    unlocked ? "pressable" : "opacity-45",
                  )}
                >
                  <PixelBuddy buddy={item.id} className="size-10" />
                  {!unlocked && <Lock className="absolute size-4" />}
                  <span className="sr-only">{item.name}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">New friends at 100, 300, 600 and 1,000 XP.</p>
        </div>
      </div>
    </section>
  );
}
