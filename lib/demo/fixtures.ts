// Entirely synthetic, public fixtures. No production accounts or database access.
export const demoQuestions = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    prompt: "Solve $2x + 5 = 13$.",
    skill: "Linear equations",
    correct: 0,
    options: ["$x=4$", "$x=9$", "$x=3$"],
    explanation: "Subtract 5 from both sides, then divide by 2: $x=(13-5)/2=4$."
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    prompt: "Simplify $a^2 \\times a^3$.",
    skill: "Indices",
    correct: 1,
    options: ["$a^6$", "$a^5$", "$2a^3$"],
    explanation: "When multiplying powers with the same base, add the exponents: $a^{2+3}=a^5$."
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    prompt: "Find the mean of 2, 4 and 9.",
    skill: "Descriptive statistics",
    correct: 2,
    options: ["4", "6", "5"],
    explanation: "Add the values and divide by their count: $(2+4+9)/3=5$."
  }
];
export function demoOptionId(questionIndex: number, optionIndex: number) {
  return `30000000-0000-4000-8000-${String(questionIndex * 10 + optionIndex + 1).padStart(12, "0")}`;
}
