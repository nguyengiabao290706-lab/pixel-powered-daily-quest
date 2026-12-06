import { describe, expect, it } from "vitest";

import {
  ROOT,
  buildShelf,
  computePlan,
  spanText,
  splitRow,
  toggleMark,
  type PageInfo,
  type Row,
} from "@/lib/notebook";

const ID = "40574293-cf24-808d-80d4-f41b98a9ebcf";
const OTHER_ID = "40674293-cf24-8087-8a22-d0845806b27f";

function row(id: string, text: string, type: Row["type"] = "paragraph"): Row {
  return { id, key: id, type, spans: [{ text }], depth: 0 };
}

describe("Notebook Notion save plans", () => {
  it("updates only the block whose text changed", () => {
    const base = [row(ID, "Before"), row(OTHER_ID, "Leave me")];
    const next = [row(ID, "After"), row(OTHER_ID, "Leave me")];
    const plan = computePlan(base, next);

    expect(plan).toEqual({
      ok: true,
      ops: [{ op: "update", id: ID, type: "paragraph", spans: [{ text: "After" }] }],
    });
  });

  it("appends a newly written block under the page", () => {
    const plan = computePlan([], [{ key: "new-0", type: "paragraph", spans: [{ text: "New lesson" }], depth: 0 }]);

    expect(plan).toEqual({
      ok: true,
      ops: [{ op: "append", parent: { key: ROOT }, after: null, children: [{ key: "new-0", type: "paragraph", spans: [{ text: "New lesson" }] }] }],
    });
  });

  it("deletes a block removed from the note", () => {
    const plan = computePlan([row(ID, "Remove me")], []);

    expect(plan).toEqual({ ok: true, ops: [{ op: "delete", id: ID }] });
  });

  it("refuses to rebuild a Notion-only image", () => {
    const image = (id: string): Row => ({ id, key: id, type: "image", spans: [], depth: 0, fixed: true, view: { kind: "image", url: "https://example.com/image.png", caption: "" } });
    const plan = computePlan([image(ID), image(OTHER_ID)], [image(OTHER_ID), image(ID)]);

    expect(plan).toEqual({ ok: false, reason: "fixed" });
  });
});

describe("Notebook editing", () => {
  it("bolds exactly the selected text", () => {
    const spans = toggleMark([{ text: "tiny little win" }], 5, 11, "b");

    expect(spans).toEqual([{ text: "tiny " }, { text: "little", b: true }, { text: " win" }]);
  });

  it("Enter splits a paragraph at the caret", () => {
    const result = splitRow([row(ID, "hello world")], 0, 5, "new-0");

    expect(result?.rows.map((r) => spanText(r.spans))).toEqual(["hello", " world"]);
    expect(result?.caret).toEqual({ key: "new-0", offset: 0 });
  });

  it("groups child pages under their Notion parent", () => {
    const page = (id: string, title: string, parentId: string | null): PageInfo => ({ id, title, parentId, edited: "2026-12-06", created: "2026-12-06" });
    const shelf = buildShelf([page(OTHER_ID, "Chapter", ID), page(ID, "Daily Quest Notebook", null)]);

    expect(shelf.roots.map((p) => p.title)).toEqual(["Daily Quest Notebook"]);
    expect(shelf.childrenOf.get(ID)?.map((p) => p.title)).toEqual(["Chapter"]);
  });
});
