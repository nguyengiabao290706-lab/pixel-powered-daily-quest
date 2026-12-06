import { BookOpen, Lock, MoonStar } from "lucide-react";

import mochiCat from "@/assets/mochi-cat.gif.asset.json";
import momoBunny from "@/assets/momo-bunny.gif.asset.json";
import nibblesHamster from "@/assets/nibbles-hamster.gif.asset.json";
import puddlesDuck from "@/assets/puddles-duck.gif.asset.json";
import toastieEggToast from "@/assets/toastie-egg-toast.gif.asset.json";
import { PixelBurst } from "@/components/quest/parts";
import { BREAK_TIPS, BUDDY_UNLOCKS, type Buddy, type FocusTimer } from "@/lib/focus";
import { cn } from "@/lib/utils";

// Keep legacy saved ids working while the new artwork has its own identity.
const BUDDY_ART: Record<Buddy, string> = {
  cat: mochiCat.url,
  bunny: momoBunny.url,
  frog: nibblesHamster.url,
  duck: puddlesDuck.url,
  bear: toastieEggToast.url,
};

export function buddyName(buddy: Buddy): string {
  return BUDDY_UNLOCKS.find((item) => item.id === buddy)?.name ?? "Mochi";
}

function BuddySprite({ buddy, className }: { buddy: Buddy; className?: string }) {
  const name = buddyName(buddy);
  return <img src={BUDDY_ART[buddy]} alt={`${name}, your animated focus buddy`} className={cn("object-contain [image-rendering:pixelated]", className)} />;
}

export function BuddyStage({
  buddy,
  timer,
  celebration,
  completedSessions,
}: {
  buddy: Buddy;
  timer: FocusTimer | null;
  celebration: number;
  completedSessions: number;
}) {
  const paused = timer?.status === "paused";
  const onBreak = timer?.phase === "shortBreak" || timer?.phase === "longBreak";
  const working = timer?.phase === "focus" && timer.status === "running";
  const name = buddyName(buddy);
  const tip = BREAK_TIPS[completedSessions % BREAK_TIPS.length] ?? BREAK_TIPS[0];
  const speech = paused ? "Oh! Should we stretch or keep going?" : onBreak ? "Rest is part of the quest. I'll nap too." : working ? "I'm focusing with you. One pixel at a time!" : "Ready when you are. Tiny steps count!";

  return (
    <div className="text-center">
      <div className="relative mx-auto flex h-56 items-center justify-center">
        {celebration > 0 && <PixelBurst key={celebration} />}
        <div className={cn("relative flex h-full w-full items-center justify-center", working && "buddy-type", onBreak && "bob", paused && "pixel-bounce")}>
          <BuddySprite buddy={buddy} className="h-56 w-auto max-w-none" />
          {paused && <span className="chunky-sm absolute right-[18%] top-1 grid size-9 place-items-center bg-butter font-display text-sm">?</span>}
          {onBreak && <span aria-label="Sleeping" className="absolute right-[16%] top-2 font-display text-xs">Zzz</span>}
        </div>
      </div>
      <p className="mt-1 font-display text-[10px]">{name}</p>
      <p role="status" className="mx-auto mt-2 max-w-md rounded-xl border-2 border-dashed border-foreground/40 bg-folder px-3 py-2 text-lg leading-tight">{speech}</p>
      {working && <p className="mt-2 inline-flex items-center gap-2 text-base text-muted-foreground"><BookOpen className="size-4" /> {name} is keeping you company</p>}
      {onBreak && (
        <div className="mx-auto mt-3 max-w-md rounded-xl border-[3px] border-foreground bg-butter/70 p-3 text-left">
          <p className="flex items-center gap-2 font-display text-[9px] uppercase"><MoonStar className="size-4" /> Gentle break tip</p>
          <p className="mt-2 font-heading text-xl font-bold">{tip.title}</p>
          <p className="mt-1 text-base leading-snug">{tip.text}</p>
        </div>
      )}
    </div>
  );
}

export function BuddyPicker({ xp, buddy, onSelect }: { xp: number; buddy: Buddy; onSelect: (buddy: Buddy) => void }) {
  return (
    <div className="mt-5 border-t-2 border-dashed border-foreground/25 pt-4 text-center">
      <p className="mb-2 font-display text-[8px] uppercase">Choose your buddy</p>
      <div className="mx-auto grid max-w-sm grid-cols-5 gap-1.5">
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
              <BuddySprite buddy={item.id} className="size-12" />
              {!unlocked && <Lock className="absolute size-4" />}
              <span className="sr-only">{item.name}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">New friends at 100, 300, 600 and 1,000 XP.</p>
    </div>
  );
}
