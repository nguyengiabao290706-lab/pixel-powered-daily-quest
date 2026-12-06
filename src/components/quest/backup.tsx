import { useRef } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";

import { useQuest } from "@/hooks/use-quest";

/** Download all data as a JSON file, or restore it from one. */
export function BackupButtons() {
  const { state, restore } = useQuest();
  const input = useRef<HTMLInputElement>(null);

  const download = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daily-quest-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast("Backup saved!");
  };

  const load = async (file: File) => {
    const text = await file.text();
    if (!window.confirm("Replace everything in this browser with this backup?")) return;
    toast(restore(text) ? "Backup restored!" : "That file isn't a Beo's Daily Space backup.");
  };

  const btn = "chunky-sm pressable gloss flex items-center gap-1.5 bg-mint px-2.5 py-1.5 font-display text-[9px]";
  return (
    <div className="ml-auto flex shrink-0 gap-2">
      <button type="button" onClick={download} className={btn} title="Download backup">
        <Download aria-hidden className="size-4" /> <span className="hidden sm:inline">Backup</span>
      </button>
      <button type="button" onClick={() => input.current?.click()} className={btn} title="Restore backup">
        <Upload aria-hidden className="size-4" /> <span className="hidden sm:inline">Restore</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void load(f);
        }}
      />
    </div>
  );
}
