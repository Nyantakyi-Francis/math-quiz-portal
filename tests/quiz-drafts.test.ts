import { describe, expect, it } from "vitest";
import { draftKey, parseDraft } from "@/lib/quiz/drafts";
const questions = [{ id: "q", options: [{ id: "o" }] }];
const draft = {
  version: 1,
  id: "10000000-0000-4000-8000-000000000001",
  answers: { q: "o" },
  locked: true,
  updatedAt: 1000
};
describe("saved drafts", () => {
  it("separates accounts and assignments", () => {
    expect(draftKey("a", "math", null)).not.toBe(draftKey("b", "math", null));
    expect(draftKey("a", "math", "assigned")).not.toBe(draftKey("a", "math", null));
  });
  it("restores locked retry payloads and rejects changed options, expired and corrupt records", () => {
    expect(parseDraft(JSON.stringify(draft), questions, 2000)?.locked).toBe(true);
    expect(parseDraft(JSON.stringify(draft), [], 2000)).toBeNull();
    expect(parseDraft(JSON.stringify(draft), questions, 8 * 86400000)).toBeNull();
    expect(parseDraft("{bad", questions)).toBeNull();
  });
});
