import { describe, it, expect } from "vitest";
import { DEFAULT_STATE, type QuestState } from "@/lib/quest";
import { mergeProgress, syncProgress, type CloudProgress } from "@/lib/quest-sync";

const base = (): QuestState => structuredClone(DEFAULT_STATE);
describe("safe cross-device progress", () => {
  it("keeps an iPhone habit and MacBook mood edited on the same day", () => {
    const local = base();
    const remote = base();
    local.log["2026-12-06"] = { blocks: {}, habits: { read: "full" } };
    remote.log["2026-12-06"] = { blocks: {}, habits: {}, mood: "cozy" };
    const result = mergeProgress(base(), local, remote);
    expect(result.state.log["2026-12-06"]).toEqual({
      blocks: {},
      habits: { read: "full" },
      mood: "cozy",
    });
    expect(result.conflicts).toEqual([]);
  });
  it("preserves journal entries added independently on two devices", () => {
    const local = base();
    const remote = base();
    local.journal.push({
      id: "iphone",
      kind: "daily",
      title: "Walk",
      body: "Park",
      created: "2026-12-06",
    });
    remote.journal.push({
      id: "mac",
      kind: "daily",
      title: "Study",
      body: "Done",
      created: "2026-12-06",
    });
    expect(
      mergeProgress(base(), local, remote)
        .state.journal.map((e) => e.id)
        .sort(),
    ).toEqual(["iphone", "mac"]);
  });
  it("preserves Focus sessions added independently on two devices", () => {
    const local = base();
    const remote = base();
    local.focus.sessions.push({ id: "phone-focus", tagId: "law", startedAt: 1, seconds: 1500, mode: "pomodoro", completed: true });
    remote.focus.sessions.push({ id: "mac-focus", tagId: "project", startedAt: 2, seconds: 2700, mode: "pomodoro", completed: true });
    const result = mergeProgress(base(), local, remote);
    expect(result.state.focus.sessions.map((entry) => entry.id).sort()).toEqual(["mac-focus", "phone-focus"]);
    expect(result.conflicts).toEqual([]);
  });

  it("keeps deletions rather than resurrecting a deleted entry", () => {
    const original = base();
    original.titles = { block: "Old", other: "Before" };
    const local = base();
    local.titles = { other: "Before" };
    const remote = structuredClone(original);
    remote.titles["other"] = "After";
    expect(mergeProgress(original, local, remote).state.titles).toEqual({ other: "After" });
  });
  it("does not silently overwrite conflicting edits", async () => {
    const original = base();
    original.titles["block"] = "Original";
    const local = structuredClone(original);
    local.titles["block"] = "iPhone";
    const remote = structuredClone(original);
    remote.titles["block"] = "MacBook";
    let writes = 0;
    const result = await syncProgress(
      {
        read: async () => ({ state: remote, revision: 2 }),
        write: async () => {
          writes++;
          return null;
        },
      },
      original,
      local,
    );
    expect(result.saved).toBe(false);
    expect(writes).toBe(0);
    expect(mergeProgress(original, local, remote, "remote").state.titles["block"]).toBe("MacBook");
  });
  it("retries concurrent saves and preserves both devices' changes", async () => {
    const local = base();
    local.titles["iphone"] = "Phone";
    let row: CloudProgress = { state: base(), revision: 0 };
    let writes = 0;
    const result = await syncProgress(
      {
        read: async () => structuredClone(row),
        write: async (state, revision) => {
          writes++;
          if (writes === 1) {
            row.state.titles["mac"] = "Laptop";
            row.revision++;
            return null;
          }
          if (revision !== row.revision) return null;
          row = { state, revision: row.revision + 1 };
          return row;
        },
      },
      base(),
      local,
    );
    expect(result.saved).toBe(true);
    expect(row.state.titles).toEqual({ mac: "Laptop", iphone: "Phone" });
  });
  it("leaves local progress untouched when offline", async () => {
    const local = base();
    local.titles["block"] = "Keep me";
    await expect(
      syncProgress(
        {
          read: async () => {
            throw new Error("Offline");
          },
          write: async () => null,
        },
        base(),
        local,
      ),
    ).rejects.toThrow("Offline");
    expect(local.titles["block"]).toBe("Keep me");
  });
});
