import { NextResponse } from "next/server";
import { demoQuestions, demoOptionId } from "@/lib/demo/fixtures";
import { validateQuizSubmissionBody } from "@/lib/quiz/validation";
import { isUuid } from "@/lib/http/validation";
import { renderAnswerReview } from "@/lib/quiz/review";
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if ((await params).slug !== "reviewer")
    return NextResponse.json({ error: "Demo not found" }, { status: 404 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const valid = validateQuizSubmissionBody(body);
  if (!valid.ok || !isUuid(body.sessionId))
    return NextResponse.json({ error: "Invalid demo submission" }, { status: 400 });
  const breakdown = demoQuestions.map((q, i) => {
    const selected =
      valid.value.answers.find((a) => a.questionId === q.id)?.selectedOptionId ?? null;
    const choice = q.options.findIndex((_, n) => demoOptionId(i, n) === selected);
    return renderAnswerReview({
      questionId: q.id,
      prompt: q.prompt,
      skill: q.skill,
      version: "demo-v1",
      selectedOptionId: choice < 0 ? null : selected,
      selectedOptionText: q.options[choice] ?? null,
      correctOptionId: demoOptionId(i, q.correct),
      correctOptionText: q.options[q.correct],
      isCorrect: choice === q.correct,
      explanation: q.explanation
    });
  });
  const scoreRaw = breakdown.filter((a) => a.isCorrect).length;
  return NextResponse.json(
    {
      attemptId: body.sessionId,
      scoreRaw,
      scoreTotal: 3,
      scorePercent: Math.round((1000 * scoreRaw) / 3) / 10,
      incorrectCount: 3 - scoreRaw,
      breakdown,
      messageSubject:
        "Synthetic demonstration result. Nothing was written to the learner database.",
      feedbackReleased: true,
      mode: "practice"
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
