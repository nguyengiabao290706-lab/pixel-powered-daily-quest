import {
  Award,
  BookOpen,
  Check,
  Coffee,
  GraduationCap,
  Hourglass,
  Laptop,
  Play,
  Shuffle,
  Star,
  StarHalf,
  type LucideIcon,
} from "lucide-react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

import type { BlockStatus, BlockType } from "@/lib/quest";
import { cn } from "@/lib/utils";

export type Color = "pink" | "mint" | "lavender" | "butter";

export const COLOR_BG: Record<Color, string> = {
  pink: "bg-pink",
  mint: "bg-mint",
  lavender: "bg-lavender",
  butter: "bg-butter",
};

export const TYPE_VIEW: Record<BlockType, { label: string; Icon: LucideIcon; color: Color }> = {
  class: { label: "Class", Icon: GraduationCap, color: "lavender" },
  study: { label: "Study", Icon: BookOpen, color: "pink" },
  project: { label: "Project", Icon: Laptop, color: "mint" },
  rest: { label: "Rest", Icon: Coffee, color: "butter" },
  exam: { label: "Exam", Icon: Award, color: "pink" },
  random: { label: "Random", Icon: Shuffle, color: "lavender" },
};

export function IconTile({
  Icon,
  color,
  className,
}: {
  Icon: LucideIcon;
  color: Color;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("chunky-sm gloss grid size-12 shrink-0 place-items-center", COLOR_BG[color], className)}
    >
      <Icon className="size-6" strokeWidth={2.5} />
    </span>
  );
}

export function ChunkyButton({
  color = "pink",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { color?: Color | "card" }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "chunky-sm pressable gloss inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 font-display text-[10px] uppercase leading-none tracking-wide disabled:opacity-60",
        color === "card" ? "bg-card" : COLOR_BG[color],
        className,
      )}
    >
      {children}
    </button>
  );
}

const STATUS_VIEW: Record<BlockStatus, { label: string; name: string; bg: string; Icon: LucideIcon }> = {
  none: { label: "START", name: "Not started", bg: "bg-butter", Icon: Play },
  progress: { label: "GOING", name: "In progress", bg: "bg-pink", Icon: Hourglass },
  partial: { label: "PARTLY", name: "Partial", bg: "bg-lavender", Icon: StarHalf },
  done: { label: "DONE", name: "Done", bg: "bg-mint", Icon: Check },
};

/** One tap moves a block along: not started, in progress, partial, done. There is no failed state. */
export function BlockStatusButton({
  status,
  title,
  disabled,
  onClick,
}: {
  status: BlockStatus;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const view = STATUS_VIEW[status];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${title}: ${view.name}`}
      title="Tap to change status"
      className={cn(
        "chunky-sm pressable gloss inline-flex h-12 w-[6.25rem] shrink-0 items-center justify-center gap-1.5 font-display text-[10px] leading-none disabled:cursor-default disabled:opacity-60",
        view.bg,
      )}
    >
      <view.Icon key={status} className="pop-in size-4" strokeWidth={3.5} />
      {view.label}
    </button>
  );
}

export function Panel({
  title,
  color,
  aside,
  children,
  className,
}: {
  title: string;
  color: Color;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("chunky overflow-hidden bg-card", className)}>
      <header
        className={cn(
          "gloss flex items-center justify-between gap-3 border-b-[3px] border-foreground px-4 py-3",
          COLOR_BG[color],
        )}
      >
        <h2 className="min-w-0 truncate font-heading text-xl font-bold leading-none tracking-normal sm:text-2xl">{title}</h2>
        {aside ? <div className="shrink-0 text-lg leading-none">{aside}</div> : null}
      </header>
      <div className="p-3 sm:p-4">{children}</div>
    </section>
  );
}

export function XpBar({
  value,
  max,
  label,
  color = "pink",
}: {
  value: number;
  max: number;
  label: string;
  color?: Color;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 100;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max > 0 ? max : value}
      aria-valuenow={value}
      className="h-6 overflow-hidden rounded-full border-[3px] border-foreground bg-card"
    >
      <div
        className={cn("candy-stripes h-full transition-[width] duration-500", COLOR_BG[color])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Loading() {
  return (
    <div className="chunky mx-auto my-10 max-w-sm bg-card p-6 text-center">
      <Star aria-hidden className="bob mx-auto size-10 fill-butter" strokeWidth={2.5} />
      <p className="mt-3 font-display text-xs">Loading your quest...</p>
    </div>
  );
}

export function PageTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-5">
      <h1 className="font-heading text-2xl font-bold leading-snug tracking-normal sm:text-3xl">{title}</h1>
      <p className="mt-2 text-muted-foreground">{sub}</p>
    </div>
  );
}

/* ---------- pixel art ---------- */

// 12x12 sprites, one per level. g leaf, s soil, y butter, p pink, o outline.
const PLANTS: string[][] = [
  [
    "............",
    "............",
    "............",
    "............",
    "............",
    ".....oo.....",
    "....oyyo....",
    "....oyyo....",
    ".....oo.....",
    "ssssssssssss",
    "ssssssssssss",
    "............",
  ],
  [
    "............",
    "............",
    "............",
    ".......gg...",
    "...gg.ggg...",
    "...ggggg....",
    ".....gg.....",
    ".....gg.....",
    ".....gg.....",
    "ssssssssssss",
    "ssssssssssss",
    "............",
  ],
  [
    "............",
    ".....gg.....",
    "....gggg....",
    ".gg..gg..gg.",
    ".ggg.gg.ggg.",
    "..gggggggg..",
    ".....gg.....",
    ".....gg.....",
    ".....gg.....",
    "ssssssssssss",
    "ssssssssssss",
    "............",
  ],
  [
    ".....gg.....",
    "....gggg....",
    ".gg.gggg.gg.",
    ".ggg.gg.ggg.",
    "..gggggggg..",
    ".gg..gg..gg.",
    ".ggg.gg.ggg.",
    "..gggggggg..",
    ".....gg.....",
    "ssssssssssss",
    "ssssssssssss",
    "............",
  ],
  [
    "....pp.pp...",
    "...pppppp...",
    "..ppyyyypp..",
    "...pyyyyp...",
    "..ppyyyypp..",
    "...pppppp...",
    "....pggp....",
    ".gg..gg..gg.",
    "..gggggggg..",
    ".....gg.....",
    "ssssssssssss",
    "ssssssssssss",
  ],
];

const PIXEL_FILL: Record<string, string> = {
  g: "var(--leaf)",
  s: "var(--foreground)",
  o: "var(--foreground)",
  y: "var(--butter)",
  p: "var(--pink)",
};

/** The little avatar that grows with each level, from Seed to Blooming Flower. */
export function PixelPlant({ level, className }: { level: number; className?: string }) {
  const rows = PLANTS[Math.min(Math.max(level, 1), PLANTS.length) - 1] ?? [];
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden className={className}>
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => {
          const fill = PIXEL_FILL[ch];
          return fill ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} /> : null;
        }),
      )}
    </svg>
  );
}

const BURST: { dx: number; dy: number; bg: string }[] = [
  { dx: 0, dy: -46, bg: "bg-pink" },
  { dx: 34, dy: -34, bg: "bg-butter" },
  { dx: 48, dy: 0, bg: "bg-mint" },
  { dx: 34, dy: 34, bg: "bg-lavender" },
  { dx: 0, dy: 46, bg: "bg-pink" },
  { dx: -34, dy: 34, bg: "bg-butter" },
  { dx: -48, dy: 0, bg: "bg-mint" },
  { dx: -34, dy: -34, bg: "bg-lavender" },
];

/** Render with a changing `key` to replay the burst. */
export function PixelBurst() {
  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 z-10">
      {BURST.map((p, i) => (
        <span
          key={i}
          className={cn("pixel-burst absolute -mt-1.5 -ml-1.5 size-3 border-2 border-foreground", p.bg)}
          style={{ "--dx": `${p.dx}px`, "--dy": `${p.dy}px` } as CSSProperties}
        />
      ))}
    </span>
  );
}
