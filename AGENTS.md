<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Daily Quest architecture
- All rules (XP, levels, status cycles, stamps, grace-token streak, dashboard sums) are pure functions in `src/lib/quest.ts`, tested in `src/test/quest.test.ts`. Why: rules must be testable without a browser.
- Signed-in progress lives in owner-only Cloud tables; QuestProvider keeps account-scoped offline caches after hydration and preserves the legacy local entry for migration. Why: devices sync without losing the original local copy or mixing accounts.
- XP is derived from the log of ticked items, never stored as a counter. Why: it can never go negative or drift.
- A ticked block stores a snapshot (type, minutes, subject) in the day's log, and a day's stamp is recomputed and stored only when that day changes. Why: past days and stamps stay stable when the schedule is edited.
- The viewed day (`/?d=`) and month (`/stamps?m=`) live in the URL, omitted for today / this month. Why: back button and reload keep the place.
- Shared look lives in `src/components/quest/parts.tsx` and the `chunky`, `pressable`, `gloss` utilities in `src/styles.css`; the folder tabs live in `Folder` in `src/routes/__root.tsx`. Why: keeps every screen cohesive.
- A day's `complete` flag (reward unlocked, +20 XP, gold star) is stored with the stamp in `withDay`, never recomputed for past days. Why: same stability as stamps when the schedule changes.
- The study plan (dated blocks, weekly classes and their date range, exams, subjects) lives only in `src/data/schedule.ts`; `blocksForDay` builds blocks from it with ids `<date>-<start>-<type>`, and exams/subjects are derived from it. Only title edits are stored, in `state.titles`. Why: the user edits the plan by hand in one file, and ticks stay attached when titles change.

- Keep surface, ink, accent, shadow, and journal-paper styling in global CSS tokens/utilities; color comes from the shared pastel accent tokens, not per-screen one-off values. Why: one theme change reaches every page without touching quest rules.
- Use a separate `font-heading` token for brand, page and panel titles and folder tabs; preserve `font-display` and `font-sans` elsewhere. Why: heading typography changes must not alter lower-hierarchy text.
- Sync uses revision-checked writes and three-way merging in quest-sync; same-field conflicts require a choice, and saved versions are recorded by a database trigger. Why: simultaneous and offline edits must not silently overwrite progress.
- Public quest screens remain usable locally; all cloud data access uses the authenticated browser client and owner-only RLS, with one root auth subscriber and a provider remount on identity changes. Why: preserve the local app while isolating private accounts.
- Notebook uses the owner-only Notion connector through server functions; pure block/save rules live in `src/lib/notebook.ts`, provider calls in `notion.server.ts`, and the editor in `src/components/notebook/`. Why: Notion credentials never reach the browser and sync rules remain testable.
- Focus timing rules live in `src/lib/focus.ts`; active timers use timestamps in localStorage, while sessions, presets and buddy choices live in synced quest state. Why: refreshes stay accurate and Focus XP remains derived from saved minutes.
