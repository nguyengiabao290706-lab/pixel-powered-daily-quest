import { createFileRoute } from "@tanstack/react-router";

import { FocusLog } from "@/components/focus/log";
import { FocusTimer } from "@/components/focus/timer";
import { Loading, PageTitle } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import { BUDDY_UNLOCKS } from "@/lib/focus";

export const Route = createFileRoute("/focus")({
  head: () => ({
    meta: [
      { title: "Focus | Beo's Daily Space" },
      { name: "description", content: "A cozy Pomodoro and stopwatch corner with Mochi, gentle breaks, focus logs and encouraging XP." },
      { property: "og:title", content: "Focus with Mochi | Beo's Daily Space" },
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
      <PageTitle title={`Focus with ${buddyName}`} sub="A cozy little corner for one thing at a time. Pausing is always okay." />
      <FocusTimer />
      <FocusLog />
    </>
  );
}
