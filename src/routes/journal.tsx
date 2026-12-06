import { createFileRoute, redirect } from "@tanstack/react-router";

// The old mailbox URL remains valid after Journal became the Notion Notebook.
export const Route = createFileRoute("/journal")({
  beforeLoad: () => {
    throw redirect({ to: "/notebook", replace: true });
  },
});
