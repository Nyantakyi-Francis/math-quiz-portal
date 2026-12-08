import { describe, expect, it } from "vitest";
import { summariseAnswers, summariseSkills, type AnswerSnapshot } from "@/lib/classroom/reports";
const base: AnswerSnapshot = {
  questionId: "q",
  prompt: "Test",
  skill: "Addition",
  version: "v1",
  selectedOptionId: null,
  selectedOptionText: null,
  correctOptionId: "c",
  correctOptionText: "4",
  isCorrect: false,
  explanation: null
};
describe("classroom reporting", () => {
  it("separates unanswered responses from wrong choices and versions", () => {
    const reviews = [
      [base],
      [{ ...base, selectedOptionId: "w", selectedOptionText: "5" }],
      [{ ...base, selectedOptionId: "c", isCorrect: true }],
      [{ ...base, version: "v2" }]
    ];
    expect(summariseAnswers(reviews)[0]).toMatchObject({
      count: 3,
      correct: 1,
      unanswered: 1,
      wrongOptions: { "5": 1 }
    });
    expect(summariseAnswers(reviews)).toHaveLength(2);
    expect(summariseSkills(reviews)).toEqual([{ skill: "Addition", correct: 1, total: 4 }]);
  });
});
