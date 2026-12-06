import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  Cloud,
  CloudCheck,
  CloudOff,
  LoaderCircle,
  LogOut,
  RefreshCw,
  History,
} from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useQuest } from "@/hooks/use-quest";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Json } from "@/integrations/supabase/types";

const labels = {
  local: "Sign in to sync",
  loading: "Connecting…",
  saving: "Saving…",
  synced: "Saved to cloud",
  offline: "Not synced — retry",
  conflict: "Review conflicting edits",
};
export function CloudAccount() {
  const {
    user,
    loaded,
    syncStatus,
    migrationPending,
    migrate,
    resolveConflict,
    retrySync,
    restore,
  } = useQuest();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<Array<{
    id: string;
    state: Json;
    created_at: string;
  }> | null>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const Icon =
    syncStatus === "synced"
      ? CloudCheck
      : syncStatus === "offline"
        ? CloudOff
        : syncStatus === "saving" || syncStatus === "loading"
          ? LoaderCircle
          : Cloud;
  const signIn = async (provider: "google" | "lovable") => {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) toast.error("Sign-in didn't finish. Please try again.");
      else setOpen(false);
    } catch {
      toast.error("Sign-in couldn't connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    if (
      syncStatus !== "synced" &&
      !window.confirm(
        "Some changes may not be in the cloud yet. They will stay in this browser for this account. Sign out anyway?",
      )
    )
      return;
    setBusy(true);
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setOpen(false);
      await router.navigate({ to: "/", replace: true });
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const history = async () => {
    if (!user) return;
    setBusy(true);
    const { data, error } = await supabase
      .from("quest_state_backups")
      .select("id, state, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) toast.error("Saved versions couldn't load. Please try again.");
    else setVersions(data);
    setBusy(false);
  };
  const required = loaded && (migrationPending || syncStatus === "conflict");
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={syncStatus === "loading"}
        className="chunky-sm gloss shrink-0 bg-lavender px-2 font-sans text-base"
        title={labels[syncStatus]}
        aria-label={user ? "Cloud account" : "Sign in to sync"}
        onClick={() => setOpen(true)}
      >
        <Icon
          aria-hidden
          className={
            syncStatus === "saving" || syncStatus === "loading" ? "motion-safe:animate-spin" : ""
          }
        />
        <span className="hidden md:inline" role="status">
          {labels[syncStatus]}
        </span>
      </Button>
      <Dialog
        open={open || required}
        onOpenChange={(next) => {
          if (!required) setOpen(next);
        }}
      >
        <DialogContent className="chunky max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto bg-folder font-sans text-lg">
          <DialogTitle className="font-heading text-2xl font-bold tracking-normal">
            {migrationPending
              ? "Keep your progress"
              : syncStatus === "conflict"
                ? "Two devices, one edit"
                : user
                  ? "Your cloud account"
                  : "Welcome to Beo's Daily Space"}
          </DialogTitle>
          <DialogDescription className="font-sans text-lg">
            {migrationPending
              ? "Progress was found in this browser. Your original local copy will remain untouched."
              : syncStatus === "conflict"
                ? "The same item changed on both devices. Choose which conflicting edits to keep; other changes are combined. Previous cloud versions stay available."
                : user
                  ? labels[syncStatus]
                  : "Sign in with the same account on your iPhone and MacBook."}
          </DialogDescription>
          {migrationPending ? (
            <div className="grid gap-3">
              <Button
                className="bg-mint text-foreground"
                disabled={!loaded}
                onClick={() => migrate(true)}
              >
                Import this device’s progress
              </Button>
              <p className="text-muted-foreground">
                Existing cloud progress is combined; for matching items, this device’s values take
                priority.
              </p>
              <Button variant="outline" onClick={() => migrate(false)}>
                Use cloud progress only
              </Button>
            </div>
          ) : syncStatus === "conflict" ? (
            <div className="grid gap-3">
              <Button variant="outline" onClick={() => resolveConflict("local")}>
                Keep this device’s conflicting edits
              </Button>
              <Button variant="outline" onClick={() => resolveConflict("remote")}>
                Keep cloud conflicting edits
              </Button>
            </div>
          ) : user ? (
            <div className="grid gap-3">
              <p className="break-all">{user.email}</p>
              {syncStatus === "offline" && (
                <p className="text-destructive">
                  Changes are not saved to the cloud yet. Keep this browser’s data and retry when
                  connected.
                </p>
              )}
              <Button variant="outline" onClick={retrySync}>
                <RefreshCw /> Sync now
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => void history()}>
                <History /> Saved versions
              </Button>
              {versions && (
                <div className="grid gap-2">
                  {versions.length === 0 && <p>No saved versions yet.</p>}
                  {versions.map((v) => (
                    <Button
                      key={v.id}
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        if (
                          !window.confirm(
                            "Restore this saved version? Your current cloud version remains in saved versions. Unsynced changes on this device will be replaced; download a JSON backup first if you need them.",
                          )
                        )
                          return;
                        if (restore(JSON.stringify(v.state))) {
                          toast("Saved version restored; syncing…");
                          setVersions(null);
                        } else toast.error("This version couldn't be read; nothing was replaced.");
                      }}
                    >
                      {new Date(v.created_at).toLocaleString()}
                    </Button>
                  ))}
                </div>
              )}
              <Button
                variant="outline"
                disabled={busy || syncStatus === "saving"}
                onClick={() => void signOut()}
              >
                <LogOut /> Sign out
              </Button>
            </div>
          ) : (
            <div className="grid gap-3">
              <Button
                variant="outline"
                className="google-sign-in h-11 gap-2.5 px-3 text-sm font-medium"
                disabled={busy}
                onClick={() => void signIn("google")}
              >
                <svg
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  className="size-[18px]"
                >
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                Continue with Google
              </Button>
              <Button
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={() => void signIn("lovable")}
              >
                <LovableMark className="size-[18px]" /> Continue with Lovable
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
