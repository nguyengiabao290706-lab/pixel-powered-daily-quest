import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  useLocation,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { CloudAccount } from "@/components/quest/account";

import { ChartColumn, NotebookPen, Stamp, Star, Sun } from "lucide-react";
import { PixelTomato } from "@/components/focus/pixel-tomato";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { BackupButtons } from "../components/quest/backup";
import { SoundMenu } from "../components/quest/sound-menu";
import { QuestProvider } from "../hooks/use-quest";
import { cn } from "../lib/utils";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Beo's Daily Space" },
      {
        name: "description",
        content: "A cozy daily planner and habit tracker that feels like a 2000s browser game.",
      },
      { name: "author", content: "Lovable" },
      { name: "theme-color", content: "#f7b3d2" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Beo's Daily Space" },
      { property: "og:title", content: "Beo's Daily Space" },
      {
        property: "og:description",
        content: "A cozy daily planner and habit tracker that feels like a 2000s browser game.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icon-180.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fredoka:wght@300..700&family=Press+Start+2P&family=VT323&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const TABS = [
  { to: "/", label: "Today", Icon: Sun, bg: "bg-pink", edge: "border-b-pink" },
  { to: "/focus", label: "Focus", Icon: PixelTomato, bg: "bg-blush", edge: "border-b-blush" },
  { to: "/dashboard", label: "Dashboard", Icon: ChartColumn, bg: "bg-mint", edge: "border-b-mint" },
  { to: "/stamps", label: "Stamp Book", Icon: Stamp, bg: "bg-butter", edge: "border-b-butter" },
  {
    to: "/notebook",
    label: "Notebook",
    Icon: NotebookPen,
    bg: "bg-lavender",
    edge: "border-b-lavender",
  },
] as const;

/** The whole app sits inside one paper folder; each page is a document tab along its top edge. */
function Folder({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (l) => l.pathname });
  const active = TABS.find((t) => t.to !== "/" && pathname.startsWith(t.to)) ?? TABS[0];

  return (
    <div className="mx-auto max-w-5xl px-3 pt-5 pb-10 sm:px-4">
      <nav aria-label="Main" className="relative z-10 flex items-end gap-1 overflow-x-auto px-3 pb-1 sm:gap-2 sm:px-5">
        {TABS.map((t) => {
          const on = t.to === active.to;
          return (
            <Link
              key={t.to}
              to={t.to}
              aria-current={on ? "page" : undefined}
              className={cn(
                "gloss relative -mb-[3px] flex min-w-24 flex-1 shrink-0 flex-col items-center gap-1.5 rounded-t-2xl border-[3px] border-foreground px-2 font-heading font-bold leading-none tracking-normal outline-offset-2 focus-visible:outline-3 focus-visible:outline-dashed focus-visible:outline-foreground sm:max-w-44 sm:flex-row sm:justify-center sm:gap-2 sm:px-3",
                t.bg,
                on
                  ? cn("pt-3 pb-3 text-xs sm:pt-4 sm:text-base", t.edge)
                  : "mt-2 pt-2 pb-2 text-xs brightness-95 saturate-75 transition hover:mt-1 hover:pb-3 hover:brightness-100 hover:saturate-100 sm:text-base",
              )}
            >
              <t.Icon aria-hidden className="size-5 shrink-0" strokeWidth={2.5} />
              <span className="max-w-full truncate">{t.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="chunky overflow-hidden bg-folder">
        <div aria-hidden className={cn("gloss h-4 border-b-[3px] border-foreground", active.bg)} />
        <main className="p-3 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  useEffect(() => {
    let alive = true;
    let transition = false;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      transition = true;
      if (!alive) return;
      setUser(session?.user ?? null);
      setAuthReady(true);
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (alive && !transition) {
          setUser(data.user);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (alive && !transition) setAuthReady(true);
      });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <QuestProvider key={user?.id ?? "local"} user={user} authReady={authReady}>
        <header className="mx-auto flex max-w-5xl items-center gap-3 px-4 pt-5">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <span className="chunky-sm gloss grid size-11 shrink-0 place-items-center overflow-hidden bg-pink">
              <img src="/icon-192.png" alt="" className="size-full object-cover" />
            </span>
            <span className="font-heading text-xl font-bold leading-tight tracking-normal sm:text-3xl">
              Beo's Daily Space
            </span>
          </Link>
          <BackupButtons />
          <CloudAccount />
          <SoundMenu />
        </header>

        <Folder>
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
        </Folder>

        <Toaster
          position="top-center"
          duration={2000}
          visibleToasts={1}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast:
                "chunky gloss w-full bg-butter px-4 py-3 text-center font-display text-[10px] leading-relaxed text-foreground",
            },
          }}
        />
      </QuestProvider>
    </QueryClientProvider>
  );
}
