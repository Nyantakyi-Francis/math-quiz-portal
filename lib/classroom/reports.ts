export type AnswerSnapshot = {
  stimulus?: import("@/lib/quiz/types").QuizStimulusData | null;
  options?: { id: string; text: string }[];
  questionId: string;
  prompt: string;
  skill: string;
  objective?: string | null;
  version: string;
  selectedOptionId: string | null;
  selectedOptionText: string | null;
  correctOptionId: string;
  correctOptionText: string;
  isCorrect: boolean;
  explanation: unknown;
};

export type ClassAttempt = {
  id: string;
  learner_id: string;
  assignment_id: string | null;
  score_percent: number;
  created_at: string;
};

// Aggregate submitted answers only. Unanswered questions are not wrong choices.
export function summariseAnswers(reviews: AnswerSnapshot[][]) {
  const rows = new Map<
    string,
    {
      key: string;
      prompt: string;
      skill: string;
      count: number;
      correct: number;
      unanswered: number;
      wrongOptions: Record<string, number>;
    }
  >();
  for (const review of reviews)
    for (const answer of review) {
      const key = `${answer.questionId}:${answer.version}`;
      const row = rows.get(key) ?? {
        key,
        prompt: answer.prompt,
        skill: answer.skill,
        count: 0,
        correct: 0,
        unanswered: 0,
        wrongOptions: {}
      };
      row.count++;
      if (answer.isCorrect) row.correct++;
      else if (!answer.selectedOptionId) row.unanswered++;
      else {
        const label = answer.selectedOptionText ?? "Removed option";
        row.wrongOptions[label] = (row.wrongOptions[label] ?? 0) + 1;
      }
      rows.set(key, row);
    }
  return [...rows.values()];
}

export function summariseSkills(reviews: AnswerSnapshot[][]) {
  const skills = new Map<string, { skill: string; correct: number; total: number }>();
  for (const review of reviews)
    for (const answer of review) {
      const skill = answer.skill || "Unclassified";
      const row = skills.get(skill) ?? { skill, correct: 0, total: 0 };
      row.total++;
      row.correct += Number(answer.isCorrect);
      skills.set(skill, row);
    }
  return [...skills.values()];
}
