# Refine the Focus tab

## What you will see
- Delete any time preset from its edit dialog, with a safe fallback to another preset and no deletion of past focus sessions.
- Remove the “5 min = 1 XP” pill and the “Today by tag” panel.
- Put “Today’s focus log” and “Focus this week” side by side as equal-width panels.
- Move the animated buddy above the timer display, with its speech, break tip, and buddy picker integrated into the timer panel.
- Replace the old drawn buddies with the five supplied Pinterest animations: Mochi the cat, Bunny, Duck, Hamster, and Egg Toast. Remove their backgrounds, crop excess empty space, and preserve their motion.

## Technical work
- Add a Focus preset deletion action that selects a remaining preset; keep existing sessions unchanged as “Past tag” history.
- Simplify the Focus route and reorganize the timer, buddy, and log components without changing timer, XP, sync, or Dashboard rules.
- Prepare optimized transparent GIFs as CDN-backed app assets and map them to existing saved buddy identifiers for compatibility.
- Add a focused test for preset deletion and run the Focus/routing tests.
- Check the updated desktop and narrow-screen layouts, preset deletion, animation loading, and browser console in the preview.
