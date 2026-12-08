import { normalizeQuizExplanation } from "@/lib/quiz/explanations";
import { renderMathText } from "@/lib/math/render";
import type { AnswerSnapshot } from "@/lib/classroom/reports";
import type { QuizAnswerReview } from "@/lib/quiz/types";
export function renderAnswerReview(entry: AnswerSnapshot): QuizAnswerReview {
  const explanation = normalizeQuizExplanation(entry.explanation);
  const misconception =
    !entry.isCorrect && entry.selectedOptionId
      ? (explanation.misconceptions[entry.selectedOptionId] ?? null)
      : null;
  return {
    ...entry,
    renderedSelectedOptionText: entry.selectedOptionText
      ? renderMathText(entry.selectedOptionText)
      : null,
    renderedCorrectOptionText: renderMathText(entry.correctOptionText),
    explanation: {
      ...explanation,
      renderedSummary: renderMathText(explanation.summary),
      renderedSteps: explanation.steps.map(renderMathText),
      renderedFormula: explanation.formula ? renderMathText(explanation.formula) : null
    },
    misconception,
    renderedMisconception: misconception ? renderMathText(misconception) : null
  };
}
