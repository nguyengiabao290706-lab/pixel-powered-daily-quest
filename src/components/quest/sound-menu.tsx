import { useEffect, useState } from "react";
import { Music, Volume2, VolumeX } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { musicEnabled, setMusicEnabled, startMusic } from "@/lib/music";
import { cn } from "@/lib/utils";

import { playSfx, setSfxEnabled, sfxEnabled, useSfxClicks } from "./sfx";

/**
 * One speaker button in the header. Tap it to open a small menu with two separate switches:
 * background music and sound effects. Also starts the music when the app opens.
 */
export function SoundMenu() {
  const [music, setMusic] = useState(true);
  const [sfx, setSfx] = useState(true);
  useSfxClicks();

  useEffect(() => {
    setMusic(musicEnabled());
    setSfx(sfxEnabled());
    void startMusic();
  }, []);

  const Icon = music || sfx ? Volume2 : VolumeX;
  const label = music && sfx ? "Sound menu: music and effects on" : music ? "Sound menu: music on" : sfx ? "Sound menu: effects on" : "Sound menu: all sound off";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-sfx="tiny"
          data-music-control
          aria-label={label}
          title="Sound"
          className="chunky-sm pressable gloss grid size-9 shrink-0 place-items-center bg-lavender"
        >
          <Icon aria-hidden className="size-4" strokeWidth={3} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        data-music-control
        className="chunky w-64 border-foreground bg-card p-3 font-sans"
      >
        <p className="mb-2 font-display text-[10px] uppercase">Sound</p>
        <div className="grid gap-2">
          <Row
            icon={<Music aria-hidden className="size-4" strokeWidth={3} />}
            label="Background music"
            checked={music}
            // The click sound comes from the page-wide listener, so only the sound effects switch is silent.
            onChange={(next) => {
              setMusic(next);
              setMusicEnabled(next);
            }}
          />
          <Row
            icon={<Volume2 aria-hidden className="size-4" strokeWidth={3} />}
            label="Sound effects"
            checked={sfx}
            silent
            onChange={(next) => {
              setSfx(next);
              setSfxEnabled(next);
              if (next) playSfx("switchOn");
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Row({
  icon,
  label,
  checked,
  silent,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  silent?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-music-control
      {...(silent ? { "data-sfx": "none" } : {})}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 items-center justify-between gap-2 rounded-xl border-2 border-foreground/40 bg-folder px-3 text-left text-sm"
    >
      <span className="flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full border-2 border-foreground", checked ? "bg-mint" : "bg-card")}>
        <span
          className={cn(
            "absolute left-0.5 top-0.5 size-4 rounded-full border-2 border-foreground bg-butter transition-transform",
            checked && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}
