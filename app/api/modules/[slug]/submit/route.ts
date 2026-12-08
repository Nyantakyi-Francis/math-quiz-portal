import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { after } from 'next/server';
import { notifyMessageRecipientsByEmail } from '@/lib/email/notifications';
import { validateQuizSubmissionBody } from "@/lib/quiz/validation";
import { isUuid } from "@/lib/http/validation";
import { friendlyClassroomError } from "@/lib/classroom/server";
import { renderAnswerReview } from "@/lib/quiz/review";
import type { AnswerSnapshot } from "@/lib/classroom/reports";
import type { QuizSubmissionResult } from "@/lib/quiz/types";
import { isDraftModule } from "@/lib/data/module-status";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (isDraftModule(slug))
    return NextResponse.json(
      { error: "This module is under review." },
      { status: 400 },
    );
  const db = await createSupabaseServerClient();
  if (!db)
    return NextResponse.json(
      { error: "Quiz submission is unavailable." },
      { status: 503 },
    );
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Please sign in again. Your draft remains on this device." },
      { status: 401 },
    );
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const valid = validateQuizSubmissionBody(body);
  if (!valid.ok || !isUuid(body.sessionId))
    return NextResponse.json(
      { error: valid.ok ? "Start a quiz session first." : valid.error },
      { status: 400 },
    );
  const { data: attemptId, error } = await db.rpc("finish_quiz", {
    p_id: body.sessionId,
    p_slug: slug,
    p_answers: valid.value.answers,
  });
  if (error)
    return NextResponse.json(
      { error: friendlyClassroomError(error.message) },
      { status: 400 },
    );
  const [
    { data: attempt, error: attemptError },
    { data: review, error: reviewError },
  ] = await Promise.all([
    db
      .from("attempts")
      .select("id,score_raw,score_total,score_percent,assignment_id")
      .eq("id", attemptId)
      .eq("learner_id", user.id)
      .single(),
    db
      .from("attempt_reviews")
      .select("content")
      .eq("attempt_id", attemptId)
      .maybeSingle(),
  ]);
  if (attemptError || reviewError || !attempt)
    return NextResponse.json(
      {
        error:
          "Submission may have been saved. Retry with this draft to retrieve it safely.",
      },
      { status: 503 },
    );
  const result: QuizSubmissionResult = {
    attemptId: attempt.id,
    scoreRaw: attempt.score_raw,
    scoreTotal: attempt.score_total,
    scorePercent: Number(attempt.score_percent),
    incorrectCount: attempt.score_total - attempt.score_raw,
    messageSubject: review
      ? "Score saved. Review your answers below."
      : "Score saved. Your teacher will release the answers and explanations.",
    feedbackReleased: Boolean(review),
    mode: attempt.assignment_id ? "assignment" : "practice",
    breakdown: ((review?.content ?? []) as AnswerSnapshot[]).map(
      renderAnswerReview,
    ),
  };
  if (user.email) {
    after(async () => {
      try {
        const {data: claimed, error: claimError} = await db.rpc('claim_score_email', {p_attempt: attempt.id});
        if (!claimError && claimed) {
          await notifyMessageRecipientsByEmail({request, recipients:[{email:user.email!}],
            senderLabel:'System', subject:'Quiz score saved',
            body:`Your score is ${attempt.score_raw}/${attempt.score_total} (${Number(attempt.score_percent).toFixed(1)}%). ${result.messageSubject}`,
            linkPath:`/attempts/${attempt.id}`});
        }
      } catch {
        // Saving a score must not depend on email delivery.
        console.error('Score email notification was unavailable.');
      }
    });
  }
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
