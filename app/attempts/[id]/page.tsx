import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { classroomSession } from "@/lib/classroom/server";
import { MathText } from "@/components/math-text";
import { normalizeQuizExplanation } from "@/lib/quiz/explanations";
import { isUuid } from "@/lib/http/validation";
import type { AnswerSnapshot } from "@/lib/classroom/reports";
import { QuizStimulus } from "@/components/quiz-stimulus";
import { renderMathText } from "@/lib/math/render";
import { normalizeQuizStimulus } from "@/lib/quiz/stimuli";
export const dynamic = "force-dynamic";
export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await classroomSession();
  if (!session) notFound();
  const [{ data: attempt }, { data: review, error }] = await Promise.all([
    session.db
      .from("attempts")
      .select(
        "id,score_raw,score_total,assignment_id,started_at,completed_at,session_id,scoring_version"
      )
      .eq("id", id)
      .maybeSingle(),
    session.db.from("attempt_reviews").select("content").eq("attempt_id", id).maybeSingle()
  ]);
  if (!attempt) notFound();
  const answers = (review?.content ?? []) as AnswerSnapshot[];
  return (
    <AppShell
      title="Attempt review"
      description="Recorded answers from this submission."
      role={session.role}
      userEmail={session.user.email ?? null}
    >
      <div className="space-y-5">
        <section className="panel p-6 space-y-3">
          <h2 className="text-2xl font-bold">
            {attempt.score_raw}/{attempt.score_total}
          </h2>
          <p>
            {attempt.assignment_id ? "Assigned assessment" : "Practice"} ·{" "}
            {attempt.scoring_version ?? "Legacy scoring record"}
          </p>
          <p>
            {attempt.session_id
              ? `Elapsed session time: ${Math.max(0, Math.round((Date.parse(attempt.completed_at) - Date.parse(attempt.started_at)) / 60000))} minutes (includes interruptions; not active working time).`
              : "Start time was not measured for this legacy attempt."}
          </p>
          {error ? (
            <p role="alert">Answer review could not be loaded.</p>
          ) : !review ? (
            <p>
              Answers may be awaiting teacher release, or this is a legacy record without a saved
              question snapshot.
            </p>
          ) : (
            <p>Questions, choices and explanations are preserved as they were at submission.</p>
          )}
        </section>
        {answers.map((a, i) => {
          const explanation = normalizeQuizExplanation(a.explanation);
          const stimulus = normalizeQuizStimulus(a.stimulus);
          const renderedStimulus =
            stimulus?.type === "table"
              ? {
                  ...stimulus,
                  columns: stimulus.columns.map(renderMathText),
                  rows: stimulus.rows.map((row) => row.map(renderMathText))
                }
              : stimulus;
          return (
            <article className="panel p-6 space-y-3" key={a.questionId}>
              <h2 className="font-bold">
                Question {i + 1} · {a.skill}
              </h2>
              {renderedStimulus ? <QuizStimulus stimulus={renderedStimulus} /> : null}
              <MathText text={a.prompt} />
              {a.options ? (
                <ul className="list-disc pl-5">
                  {a.options.map((o) => (
                    <li key={o.id}>
                      <MathText text={o.text} />
                    </li>
                  ))}
                </ul>
              ) : null}
              <p>{a.isCorrect ? "Correct" : a.selectedOptionId ? "Incorrect" : "Unanswered"}</p>
              <p>
                Selected: <MathText text={a.selectedOptionText ?? "No answer"} />
              </p>
              <p>
                Correct answer: <MathText text={a.correctOptionText} />
              </p>
              <details>
                <summary className="cursor-pointer font-semibold">Explanation</summary>
                <MathText text={explanation.summary} />
                <ol className="list-decimal pl-5">
                  {explanation.steps.map((s, n) => (
                    <li key={n}>
                      <MathText text={s} />
                    </li>
                  ))}
                </ol>
                {explanation.formula ? <MathText text={explanation.formula} /> : null}
              </details>
              <p className="text-xs break-all">Content version: {a.version}</p>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}
