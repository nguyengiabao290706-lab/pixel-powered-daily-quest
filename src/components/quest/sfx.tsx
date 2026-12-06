import { useEffect } from "react";

/**
 * Cute UI sound effects, made with the Web Audio API (no audio files needed).
 * One click listener sorts every button into a family and plays that family's sound.
 * To override one button, add data-sfx="<family>" to it. data-sfx="none" keeps it silent.
 */

export type Sfx =
  | "pop" // anything else
  | "nav" // folder tabs, date and month arrows
  | "tickUp" // checking something off (rising sparkle, by step)
  | "tickDone" // finishing something (big sparkle)
  | "tickDown" // un-checking
  | "select" // mood, tag, mode chips
  | "switchOn"
  | "switchOff"
  | "go" // start / resume timer
  | "pause"
  | "stop"
  | "confirm" // add, save, okay
  | "delete"
  | "tiny" // edit, cancel, expand
  | "magic" // backup, restore, sync, account
  | "buddy"; // choosing a focus buddy

const STORE_KEY = "daily-quest:sfx";

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let lastAt = 0;

export function sfxEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSfxEnabled(on: boolean) {
  try {
    window.localStorage.setItem(STORE_KEY, on ? "on" : "off");
  } catch {
    // Sound still works for this visit if storage is unavailable.
  }
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      const soften = ctx.createBiquadFilter();
      soften.type = "lowpass";
      soften.frequency.value = 6000;
      out = ctx.createGain();
      out.gain.value = 5;
      out.connect(soften).connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return out ? { ctx, out } : null;
  } catch {
    return null;
  }
}

type Note = { f: number; to?: number; at?: number; dur?: number; vol?: number; type?: OscillatorType };

function play(notes: Note[]) {
  const a = audio();
  if (!a) return;
  for (const n of notes) {
    const t0 = a.ctx.currentTime + (n.at ?? 0);
    const dur = n.dur ?? 0.1;
    const osc = a.ctx.createOscillator();
    const gain = a.ctx.createGain();
    osc.type = n.type ?? "sine";
    osc.frequency.setValueAtTime(n.f, t0);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(n.vol ?? 0.08, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(a.out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }
}

// Pentatonic-ish pitches keep everything sounding sweet together.
const C6 = 1046.5, E6 = 1318.5, G6 = 1568, C7 = 2093;
const E5 = 659.3, G5 = 784, A5 = 880;

const SOUNDS: Record<Sfx, Note[]> = {
  pop: [{ f: 520, to: 900, dur: 0.07, vol: 0.09 }],
  nav: [{ f: 880, to: 1175, dur: 0.07, vol: 0.07, type: "triangle" }],
  tickUp: [{ f: E6, dur: 0.14, vol: 0.08 }, { f: C7, at: 0.05, dur: 0.12, vol: 0.03 }],
  tickDone: [
    { f: C6, dur: 0.12, type: "triangle" },
    { f: E6, at: 0.06, dur: 0.12, type: "triangle" },
    { f: G6, at: 0.12, dur: 0.12, type: "triangle" },
    { f: C7, at: 0.18, dur: 0.22, vol: 0.09 },
  ],
  tickDown: [{ f: A5, to: E5, dur: 0.12, vol: 0.07, type: "triangle" }],
  select: [{ f: 600, to: 1250, dur: 0.1, vol: 0.09 }],
  switchOn: [{ f: 700, dur: 0.045, type: "triangle" }, { f: 1050, at: 0.05, dur: 0.06, type: "triangle" }],
  switchOff: [{ f: 1050, dur: 0.045, type: "triangle" }, { f: 700, at: 0.05, dur: 0.06, type: "triangle" }],
  go: [
    { f: C6, dur: 0.1, type: "triangle" },
    { f: E6, at: 0.07, dur: 0.1, type: "triangle" },
    { f: G6, at: 0.14, dur: 0.16, type: "triangle" },
  ],
  pause: [{ f: G5, to: 587, dur: 0.14, vol: 0.07 }],
  stop: [{ f: 440, to: 247, dur: 0.2, vol: 0.07 }],
  confirm: [{ f: C6, dur: 0.08, type: "triangle" }, { f: G6, at: 0.07, dur: 0.14, type: "triangle" }],
  delete: [{ f: 520, to: 200, dur: 0.17, vol: 0.08 }],
  tiny: [{ f: 1000, dur: 0.035, vol: 0.05 }],
  magic: [{ f: 500, to: 1400, dur: 0.2, vol: 0.06 }, { f: C7, at: 0.12, dur: 0.16, vol: 0.04 }],
  buddy: [{ f: 900, to: 1500, dur: 0.06, vol: 0.08 }, { f: 1500, to: 1100, at: 0.07, dur: 0.07, vol: 0.08 }],
};

/** Work out which family of button this is, from its label, text and role. */
export function classify(el: HTMLElement): Sfx {
  const forced = el.closest<HTMLElement>("[data-sfx]")?.dataset["sfx"];
  if (forced && forced in SOUNDS) return forced as Sfx;

  const label = (el.getAttribute("aria-label") ?? el.getAttribute("title") ?? "").toLowerCase();
  const text = (el.textContent ?? "").trim().toLowerCase();
  const both = `${label} ${text}`;

  if (el.getAttribute("role") === "switch") return el.getAttribute("aria-checked") === "true" ? "switchOff" : "switchOn";

  // Status buttons say their current state: "Study: Not started", "Read: Empty", ...
  const state = /: (not started|in progress|partial|done|empty)$/.exec(label)?.[1];
  if (state === "not started") return "tickUp";
  if (state === "in progress") return "tickUp";
  if (state === "partial") return "tickDone";
  if (state === "empty") return "tickDone";
  if (state === "done") return "tickDown";
  if (/^mark ".*" done$/.test(label) || label === "mark as done") return "tickDone";
  if (/^mark ".*" not done$/.test(label) || label === "mark as not done") return "tickDown";

  if (/\b(delete|remove|trash)\b/.test(both)) return "delete";

  if (label.startsWith("choose ")) return "buddy";
  if (label.includes("unlocks at")) return "tiny";

  if (el.tagName === "A" || /^(previous|next) /.test(label)) {
    if (/\b(notion|http)/.test(both) || el.getAttribute("target") === "_blank") return "magic";
    return "nav";
  }

  if (el.hasAttribute("aria-pressed")) return "select";

  if (/^pause\b/.test(text)) return "pause";
  if (/^stop\b/.test(text)) return "stop";
  if (/^(start|resume)\b/.test(text)) return "go";

  if (/backup|restore|sync|cloud|sign in|sign out|save to notion/.test(both)) return "magic";
  if (/^(add|save|yes|okay|ok|done)\b/.test(label || text) || el.getAttribute("type") === "submit") return "confirm";
  if (/\b(edit|cancel|not now|collapse|expand)\b/.test(both)) return "tiny";

  return "pop";
}

const TARGETS = 'button, a[href], [role="switch"], [role="tab"], [role="button"], summary';

export function playSfx(name: Sfx) {
  play(SOUNDS[name]);
}

function onClick(event: MouseEvent) {
  if (!sfxEnabled() || document.hidden) return;
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>(TARGETS) : null;
  if (!target) return;
  if (target.hasAttribute("disabled") || target.getAttribute("aria-disabled") === "true") return;
  const now = performance.now();
  if (now - lastAt < 40) return;
  lastAt = now;
  const name = target.closest<HTMLElement>("[data-sfx]")?.dataset["sfx"];
  if (name === "none") return;
  playSfx(classify(target));
}

/** Listens for clicks on the whole page and plays the matching sound. Mount once, near the root. */
export function useSfxClicks() {
  useEffect(() => {
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
