import type { SVGProps } from "react";

/** A tiny pixel tomato, matching the app's hand-drawn folder icons. */
export function PixelTomato(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" shapeRendering="crispEdges" {...props}>
      <path d="M7 8h10v2h3v8h-2v3H6v-3H4v-8h3V8Z" fill="var(--blush)" stroke="currentColor" strokeWidth={props.strokeWidth ?? 2} />
      <path d="M12 7V3h3v2h3v2h-4v2h-4V7H7V5h3v2h2Z" fill="var(--mint)" stroke="currentColor" strokeWidth={props.strokeWidth ?? 2} />
      <path d="M7 11h2v2H7z" fill="var(--card)" />
    </svg>
  );
}
