import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookHeart, Cloud, LoaderCircle, NotebookPen, RefreshCw, Sparkles } from "lucide-react";

import { NoteWorkspace } from "@/components/notebook/editor";
import { NotebookShelf } from "@/components/notebook/shelf";
import { CloudAccount } from "@/components/quest/account";
import { ChunkyButton, PageTitle } from "@/components/quest/parts";
import { useQuest } from "@/hooks/use-quest";
import { listNotebookPages } from "@/lib/notion.functions";
import { isNotionId } from "@/lib/notebook";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notebook")({
  validateSearch: (search: Record<string, unknown>): { p?: string } => {
    const p = typeof search["p"] === "string" && isNotionId(search["p"]) ? search["p"] : undefined;
    return p ? { p } : {};
  },
  head: () => ({
    meta: [
      { title: "Notebook | Beo's Daily Space" },
      { name: "description", content: "Write and organize class notes in a cozy notebook that syncs with your Notion pages." },
      { property: "og:title", content: "Notebook | Beo's Daily Space" },
      { property: "og:description", content: "Write and organize class notes in a cozy notebook that syncs with your Notion pages." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Notebook,
});

function Notebook() {
  const { user, loaded } = useQuest();
  const { p } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pagesQuery = useQuery({
    queryKey: ["notebook-pages", user?.id],
    queryFn: () => listNotebookPages(),
    enabled: loaded && !!user,
    refetchOnWindowFocus: true,
  });
  const select = (id: string) => void navigate({ to: "/notebook", search: { p: id } });
  const back = () => void navigate({ to: "/notebook", search: {} });

  if (!loaded) return <div className="chunky bg-card p-8 text-center"><LoaderCircle className="mx-auto size-8 animate-spin" /><p className="mt-3 font-display text-[9px]">Opening your notebook...</p></div>;

  if (!user) {
    return (
      <>
        <PageTitle title="Notebook" sub="Your class notes, right beside your daily quests." />
        <div className="chunky lined-paper bg-paper px-6 py-12 text-center">
          <span className="chunky gloss bob mx-auto grid size-20 place-items-center bg-lavender"><NotebookPen aria-hidden className="size-9" strokeWidth={2.5} /></span>
          <h2 className="mt-6 font-heading text-2xl font-bold">Bring your Notion notes in</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">Sign in to read, create and edit your shared Notion pages without leaving Beo's Daily Space.</p>
          <div className="mt-6 flex justify-center"><CloudAccount /></div>
        </div>
      </>
    );
  }

  const pages = pagesQuery.data ?? [];
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle title="Notebook" sub="Class notes on cozy paper, always in step with Notion." />
        <ChunkyButton
          color="butter"
          disabled={pagesQuery.isFetching}
          onClick={() => void queryClient.invalidateQueries({ queryKey: ["notebook-pages"] })}
        >
          <RefreshCw aria-hidden className={cn("size-4", pagesQuery.isFetching && "animate-spin")} strokeWidth={3} />
          {pagesQuery.isFetching ? "Syncing..." : "Sync shelf"}
        </ChunkyButton>
      </div>

      {pagesQuery.isPending ? (
        <div className="chunky bg-card p-10 text-center"><LoaderCircle className="mx-auto size-8 animate-spin" /><p className="mt-3 font-display text-[9px]">Gathering your Notion pages...</p></div>
      ) : pagesQuery.isError ? (
        <div className="chunky bg-pink/60 p-8 text-center">
          <Cloud aria-hidden className="mx-auto size-9" />
          <h2 className="mt-4 font-heading text-2xl font-bold">The Notion shelf couldn't open</h2>
          <p className="mx-auto mt-2 max-w-lg text-muted-foreground">Check that this Beo's Daily Space account owns the Notion connection, then try again.</p>
          <ChunkyButton color="card" className="mt-5" onClick={() => void pagesQuery.refetch()}><RefreshCw className="size-4" /> Try again</ChunkyButton>
        </div>
      ) : (
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
          <div className={cn("chunky min-w-0 overflow-hidden bg-folder/80 p-3", p && "hidden lg:block")}>
            <NotebookShelf pages={pages} selectedId={p} onSelect={select} onCreated={select} />
          </div>
          {p ? (
            <NoteWorkspace pageId={p} onBack={back} onTrashed={back} />
          ) : (
            <section className="chunky lined-paper relative overflow-hidden bg-paper px-6 py-12 text-center sm:px-10">
              <span aria-hidden className="absolute bottom-0 left-7 top-0 w-0.5 bg-pink/80" />
              <span className="chunky gloss mx-auto grid size-20 place-items-center bg-butter"><BookHeart aria-hidden className="size-9" strokeWidth={2.5} /></span>
              <h2 className="mt-6 font-heading text-2xl font-bold sm:text-3xl">Pick a page and make it yours</h2>
              <p className="mx-auto mt-3 max-w-md text-muted-foreground">Your shared notebooks and chapters live on the shelf. Open one to write on this paper; every save goes straight back to Notion.</p>
              <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-foreground/50 bg-card px-4 py-2 text-base text-muted-foreground">
                <Sparkles aria-hidden className="size-4 text-cocoa" /> Autosaves after you stop typing
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
