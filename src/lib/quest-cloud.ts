import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_STATE, parseState, type QuestState } from "./quest";
import type { CloudProgress, ProgressStore } from "./quest-sync";
import type { Json } from "@/integrations/supabase/types";

function decode(row: { state: Json; revision: number }): CloudProgress {
  const state = parseState(JSON.stringify(row.state));
  if (state === DEFAULT_STATE)
    throw new Error("Cloud progress could not be read. No data was replaced.");
  return { state, revision: row.revision };
}
export function cloudStore(userId: string): ProgressStore {
  return {
    async read() {
      const { data, error } = await supabase
        .from("quest_states")
        .select("state, revision")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data ? decode(data) : null;
    },
    async write(state: QuestState, revision: number | null) {
      const json = JSON.parse(JSON.stringify(state)) as NonNullable<Json>;
      const request =
        revision === null
          ? supabase.from("quest_states").insert({ user_id: userId, state: json })
          : supabase
              .from("quest_states")
              .update({ state: json })
              .eq("user_id", userId)
              .eq("revision", revision);
      const { data, error } = await request.select("state, revision").maybeSingle();
      if (error?.code === "23505") return null;
      if (error) throw error;
      return data ? decode(data) : null;
    },
  };
}
