// Background music player. One shared <audio> element for the whole app, created only in the browser.
// Browsers block sound before the first tap, so we try to start right away and, if blocked,
// start on the very first tap, click or key press instead.

export const MUSIC_SRC = "/bg-music.mp3";
const STORE_KEY = "daily-quest:music";
const VOLUME = 0.3;
const FADE_MS = 600;

let el: HTMLAudioElement | null = null;
let fade: ReturnType<typeof setInterval> | null = null;
let waiting = false;

export function musicEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORE_KEY) !== "off";
  } catch {
    return true;
  }
}

function remember(on: boolean) {
  try {
    window.localStorage.setItem(STORE_KEY, on ? "on" : "off");
  } catch {
    // Music still works for this visit if storage is unavailable.
  }
}

function player(): HTMLAudioElement {
  if (!el) {
    el = new Audio(MUSIC_SRC);
    el.loop = true;
    el.preload = "metadata";
    el.volume = 0;
  }
  return el;
}

function fadeTo(target: number, done?: () => void) {
  const a = player();
  if (fade) clearInterval(fade);
  const steps = 15;
  const from = a.volume;
  let i = 0;
  fade = setInterval(() => {
    i++;
    a.volume = Math.min(1, Math.max(0, from + ((target - from) * i) / steps));
    if (i >= steps) {
      if (fade) clearInterval(fade);
      fade = null;
      done?.();
    }
  }, FADE_MS / steps);
}

/** Taps on the sound menu decide for themselves, so they must not start the music first. */
const IGNORE = "[data-music-control]";

function startOnFirstTap() {
  if (waiting) return;
  waiting = true;
  const events = ["pointerdown", "keydown", "touchend"] as const;
  const go = (event: Event) => {
    if (event.target instanceof Element && event.target.closest(IGNORE)) return;
    events.forEach((e) => document.removeEventListener(e, go, true));
    waiting = false;
    if (musicEnabled()) void startMusic();
  };
  events.forEach((e) => document.addEventListener(e, go, true));
}

/** Starts (or resumes) the music if it is switched on. Safe to call many times. */
export async function startMusic(): Promise<void> {
  if (typeof window === "undefined" || !musicEnabled()) return;
  const a = player();
  if (!a.paused) {
    fadeTo(VOLUME);
    return;
  }
  try {
    await a.play();
    fadeTo(VOLUME);
  } catch {
    // Blocked until the person interacts with the page.
    startOnFirstTap();
  }
}

export function setMusicEnabled(on: boolean) {
  remember(on);
  if (on) {
    void startMusic();
  } else if (el && !el.paused) {
    const a = el;
    fadeTo(0, () => a.pause());
  }
}
