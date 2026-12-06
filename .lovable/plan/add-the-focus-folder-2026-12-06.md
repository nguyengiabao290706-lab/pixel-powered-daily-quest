# Add the Focus folder

## What you will see
- A fifth **Focus** tab with a tomato icon directly after Today; all folder tabs scroll sideways on narrow screens.
- A chunky pixel timer with Pomodoro and Stopwatch, pixel-block progress, Start/Pause/Resume/Stop, and warm early-stop messages.
- Editable presets for Law, KDOE408, KDOE402, KDOE305, Project and Reading, custom tags, four-session long breaks, optional break/focus automation, soft chimes and browser notifications.
- An optional link to today's study/project blocks or unchecked to-dos; block status is only suggested and confirmed, never changed automatically.
- Mochi the pixel cat focusing beside you, with break poses/tips and bunny, frog, duck and bear unlocked by existing XP levels.
- Today's editable session log, manual sessions, per-tag daily totals and a weekly focus chart.

## Technical work
- Add Focus rules and saved sessions/presets/settings to the existing quest state and three-way sync, keeping running timers in localStorage using timestamps rather than tick counts.
- Derive Focus XP from saved focused seconds; update Dashboard to prefer actual linked minutes and otherwise count only done blocks, never both.
- Add focused unit tests for presets, timestamp calculations, XP, long breaks, linked-minute fallback and cross-device session merging.
- Verify Start/Pause/Refresh/Resume/Stop, manual log edits, mobile tab scrolling, notifications where the browser allows them, and Dashboard calculations in the preview.
