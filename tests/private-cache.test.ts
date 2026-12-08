import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { clearQuizDrafts } from "@/lib/quiz/drafts";
describe("shared-device boundaries", () => {
  it("does not intercept or cache protected class and attempt responses", () => {
    const handlers: Record<string, (event: unknown) => void> = {};
    const scope = {
      self: {
        location: { origin: "https://portal.test" },
        addEventListener: (name: string, fn: (event: unknown) => void) => {
          handlers[name] = fn;
        }
      },
      URL
    };
    runInNewContext(readFileSync("public/sw.js", "utf8"), scope);
    for (const path of [
      "/classes",
      "/classes/abc",
      "/attempts/abc",
      "/admin/question-reports",
      "/api/modules/math/submit"
    ]) {
      let intercepted = false;
      handlers.fetch({
        request: {
          method: "GET",
          url: `https://portal.test${path}`,
          mode: "navigate"
        },
        respondWith: () => {
          intercepted = true;
        }
      });
      expect(intercepted, path).toBe(false);
    }
  });
  it("clears drafts for every local account on signout while preserving theme preferences", () => {
    const data = new Map([
      ["math-quiz:draft:v1:a:module:practice", "a"],
      ["math-quiz:draft:v1:b:module:practice", "b"],
      ["math-quiz-portal-theme", "night"]
    ]);
    const storage = {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      removeItem: (key: string) => {
        data.delete(key);
      }
    } as Storage;
    clearQuizDrafts(storage);
    expect([...data.entries()]).toEqual([["math-quiz-portal-theme", "night"]]);
  });
});
