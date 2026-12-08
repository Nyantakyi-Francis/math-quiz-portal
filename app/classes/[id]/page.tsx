import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { classroomSession } from "@/lib/classroom/server";
import { isUuid } from "@/lib/http/validation";
import {
  summariseAnswers,
  summariseSkills,
  type AnswerSnapshot,
  type ClassAttempt
} from "@/lib/classroom/reports";
import { MathText } from "@/components/math-text";
import { isDraftModule } from "@/lib/data/module-status";

export const dynamic = "force-dynamic";
export default async function ClassPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await classroomSession();
  if (!session) notFound();
  const { db, user, role } = session;
  const { data: classroom } = await db
    .from("classes")
    .select("id,name,teacher_id,invite_code")
    .eq("id", id)
    .maybeSingle();
  if (!classroom) notFound();
  const teacher = role === "teacher" && classroom.teacher_id === user.id;
  const [{ data: assignments }, { data: members }, { data: moduleRows }] = await Promise.all([
    db
      .from("assignments")
      .select("id,title,module_id,attempt_limit,feedback_policy,released_at")
      .eq("class_id", id)
      .order("created_at", { ascending: false }),
    db.from("class_members").select("learner_id,display_name").eq("class_id", id),
    db
      .from("modules")
      .select("id,title,slug,question_count")
      .eq("is_published", true)
      .order("topic_order")
  ]);
  const moduleMap = new Map((moduleRows ?? []).map((m) => [m.id, m]));
  const ids = (assignments ?? []).map((a) => a.id);
  const attemptResult = ids.length
    ? await db
        .from("attempts")
        .select("id,learner_id,assignment_id,score_percent,created_at,assignments!inner(class_id)")
        .eq("assignments.class_id", id)
        .order("created_at", { ascending: false })
        .limit(1000)
    : { data: [], error: null };
  const attempts = (attemptResult.data ?? []) as ClassAttempt[];
  // Bound each IN filter so larger classes do not exceed gateway URL limits.
  const reviewBatches = teacher ? await Promise.all(
    Array.from({length: Math.ceil(attempts.length / 100)}, (_, index) => db
          .from("attempt_reviews")
          .select("attempt_id,content")
          .in("attempt_id", attempts.slice(index * 100, (index + 1) * 100).map(a => a.id))
          .limit(100))
  ) : [];
  const reviewsResult = {data: reviewBatches.flatMap(batch => batch.data ?? []),
    error: reviewBatches.find(batch => batch.error)?.error ?? null};
  const reviews = (reviewsResult.data ?? []).map((r) => r.content as AnswerSnapshot[]);
  const questions = summariseAnswers(reviews),
    skills = summariseSkills(reviews);
  const { error } = await searchParams;
  return (
    <AppShell
      title={classroom.name}
      description="Assigned Elective Mathematics work."
      role={role}
      userEmail={user.email ?? null}
    >
      <div className="space-y-6">
        <Link className="button-secondary" href="/classes">
          All classes
        </Link>
        {error ? (
          <p role="alert" className="panel p-5">
            {error}
          </p>
        ) : null}
        {teacher ? (
          <section className="panel p-6 space-y-4">
            <h2 className="text-xl font-bold">Invite learners</h2>
            <p>
              Share this invitation code privately. Anyone with a learner account and the code can
              join.
            </p>
            <code className="block break-all rounded-lg bg-slate-100 p-3 text-slate-900">
              {classroom.invite_code}
            </code>
            <form action="/classes/action" method="post">
              <input name="action" value="rotate" type="hidden" />
              <input name="classId" value={id} type="hidden" />
              <button className="button-secondary">Replace invitation code</button>
            </form>
            <h2 className="text-xl font-bold">Assign a module</h2>
            <form action="/classes/action" method="post" className="grid gap-4 sm:grid-cols-2">
              <input name="action" value="assign" type="hidden" />
              <input name="classId" value={id} type="hidden" />
              <label>
                Assignment title
                <input className="field mt-2" name="title" required maxLength={120} />
              </label>
              <label>
                Module
                <select className="field mt-2" name="moduleId" required>
                  {moduleRows
                    ?.filter((m) => m.question_count > 0 && !isDraftModule(m.slug))
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Attempt limit
                <input
                  className="field mt-2"
                  name="limit"
                  type="number"
                  min={1}
                  max={10}
                  defaultValue={1}
                  required
                />
              </label>
              <label>
                Answer feedback
                <select className="field mt-2" name="feedback">
                  <option value="immediate">After submission</option>
                  <option value="teacher_release">When I release it</option>
                </select>
              </label>
              <button className="button-primary">Create assignment</button>
            </form>
            <p className="text-sm">
              Scores are visible after submission. The feedback rule controls correct answers and
              explanations. Practice uses the same bank, so assignments are not secure examinations.
            </p>
          </section>
        ) : null}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Assignments</h2>
          {!assignments?.length ? (
            <p>No assignments yet.</p>
          ) : (
            assignments.map((a) => {
              const m = moduleMap.get(a.module_id);
              return (
                <article className="panel p-6 space-y-3" key={a.id}>
                  <h3 className="text-lg font-bold">{a.title}</h3>
                  <p>
                    {m?.title} · {a.attempt_limit} attempt(s) · Answers{" "}
                    {a.feedback_policy === "immediate" || a.released_at
                      ? "available after submission"
                      : "held until teacher release"}
                  </p>
                  {!teacher && m ? (
                    <Link className="button-primary" href={`/modules/${m.slug}?assignment=${a.id}`}>
                      Open assignment
                    </Link>
                  ) : null}
                  {teacher && a.feedback_policy === "teacher_release" && !a.released_at ? (
                    <form action="/classes/action" method="post">
                      <input name="action" value="release" type="hidden" />
                      <input name="classId" value={id} type="hidden" />
                      <input name="assignmentId" value={a.id} type="hidden" />
                      <button className="button-secondary">Release answers and explanations</button>
                    </form>
                  ) : null}
                </article>
              );
            })
          )}
        </section>
        <section className="panel p-6 space-y-4">
          <h2 className="text-xl font-bold">
            {teacher ? "Submitted work and follow-up" : "Your submitted work"}
          </h2>
          {attemptResult.error || reviewsResult.error ? (
            <p role="alert">Reports could not be loaded. Please try again.</p>
          ) : null}
          <p className="text-sm">
            Latest 1,000 submitted attempts. Practice outside these assignments is excluded.
            Follow-up uses a 70% reporting threshold, not a diagnosis or a validated measure of
            mastery. Repeated attempts are counted separately.
          </p>
          {teacher ? (
            <ul className="space-y-2">
              {members?.map((member) => {
                const work = attempts.filter((a) => a.learner_id === member.learner_id);
                return (
                  <li key={member.learner_id}>
                    {member.display_name}: {work.length} submitted attempt(s)
                    {!work.length
                      ? " — no submitted work"
                      : work[0].score_percent < 70
                        ? " — latest score below 70%; review their work"
                        : ""}
                  </li>
                );
              })}
            </ul>
          ) : null}
          <ul className="space-y-3">
            {attempts.map((a) => (
              <li key={a.id}>
                <Link className="underline" href={`/attempts/${a.id}`}>
                  {assignments?.find((t) => t.id === a.assignment_id)?.title ?? "Assignment"} ·{" "}
                  {teacher
                    ? (members?.find((m) => m.learner_id === a.learner_id)?.display_name ??
                      "Learner")
                    : "Your score"}{" "}
                  · {Number(a.score_percent).toFixed(1)}% ·{" "}
                  {new Date(a.created_at).toLocaleDateString("en-GB", {
                    timeZone: "Africa/Accra"
                  })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {teacher ? (
          <>
            <section className="panel p-6 space-y-3">
              <h2 className="text-xl font-bold">Skill summaries</h2>
              <p className="text-sm">
                Correct responses divided by recorded responses, including unanswered questions.
                Unclassified questions need authored skill tags.
              </p>
              {skills.map((s) => (
                <p key={s.skill}>
                  {s.skill}: {s.correct}/{s.total} ({Math.round((100 * s.correct) / s.total)}%)
                </p>
              ))}
            </section>
            <section className="panel p-6 space-y-5">
              <h2 className="text-xl font-bold">Questions and common wrong answers</h2>
              {questions.map((q) => (
                <article className="border-t pt-4 space-y-2" key={q.key}>
                  <MathText text={q.prompt} />
                  <p>
                    {q.skill} · Correct {q.correct}/{q.count} · Unanswered {q.unanswered}
                  </p>
                  <ul>
                    {Object.entries(q.wrongOptions)
                      .sort((a, b) => b[1] - a[1])
                      .map(([label, count]) => (
                        <li key={label}>
                          <MathText text={label} /> — selected {count} time(s)
                        </li>
                      ))}
                  </ul>
                </article>
              ))}
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
