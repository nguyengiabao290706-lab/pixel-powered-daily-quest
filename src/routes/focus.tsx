import { createFileRoute } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { PixelTomato } from "@/components/focus/pixel-tomato";

import { FocusLog } from "@/components/focus/log";
import { FocusTimer } from "@/components/focus/timer";
import { Loading, PageTitle } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import { BUDDY_UNLOCKS } from "@/lib/focus";

export const Route = createFileRoute("/focus")({
  head: () => ({
    meta: [
      { title: "Focus | Daily Quest" },
      { name: "description", content: "A cozy Pomodoro and stopwatch corner with Mochi, gentle breaks, focus logs and encouraging XP." },
      { property: "og:title", content: "Focus with Mochi | Daily Quest" },
      { property: "og:description", content: "Focus beside a pixel buddy, take gentle breaks and collect XP for every five focused minutes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Focus,
});

function Focus() {
  const { state, loaded, today } = useQuest();
  if (!loaded || !today) return <Loading />;
  const buddyName = BUDDY_UNLOCKS.find((buddy) => buddy.id === state.focus.buddy)?.name ?? "Mochi";
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle title={`Focus with ${buddyName}`} sub="A cozy little corner for one thing at a time. Pausing is always okay." />
        <div className="chunky-sm gloss flex items-center gap-2 bg-butter px-3 py-2 font-display text-[9px] uppercase">
          <PixelTomato aria-hidden className="size-5" /> 5 min = 1 XP <Heart aria-hidden className="size-4 fill-pink" />
        </div>
      </div>
      <FocusTimer />
      <FocusLog />
    </>
  );
}
