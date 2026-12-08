import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { classroomSession } from "@/lib/classroom/server";
import { MathText } from "@/components/math-text";
import { isUuid } from "@/lib/http/validation";
export const dynamic = "force-dynamic";
export default async function QuestionTagsPage({
  searchParams
}: {
  searchParams: Promise<{ module?: string; error?: string; saved?: string }>;
}) {
  const session = await classroomSession();
  if (!session || session.role !== "admin") notFound();
  const params = await searchParams;
  const { data: modules } = await session.db
    .from("modules")
    .select("id,title")
    .order("topic_order");
  const moduleId = params.module && isUuid(params.module) ? params.module : modules?.[0]?.id;
  const result = moduleId
    ? await session.db
        .from("questions")
        .select("id,prompt,metadata,order_index")
        .eq("module_id", moduleId)
        .order("order_index")
    : { data: [], error: null };
  return (
    <AppShell
      title="Question tags"
      description="Author skill and curriculum-objective labels for reports."
      role="admin"
      userEmail={session.user.email ?? null}
    >
      <div className="space-y-5">
        <p>
          Use specific, checked labels. Leave an objective blank until it has been verified against
          the intended curriculum. Tag edits change the content fingerprint; open quizzes must be
          restarted. Existing answer snapshots retain their original tags.
        </p>
        <form method="get" className="panel p-5 space-y-3">
          <label>
            Module
            <select className="field mt-2" name="module" defaultValue={moduleId}>
              {modules?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
          <button className="button-primary">Load questions</button>
        </form>
        {params.error ? (
          <p role="alert">{params.error}</p>
        ) : params.saved ? (
          <p role="status">Question tags saved.</p>
        ) : null}
        {result.error ? (
          <p role="alert">Questions could not be loaded.</p>
        ) : (
          result.data?.map((q) => (
            <article className="panel p-6 space-y-4" key={q.id}>
              <h2 className="font-bold">Question {q.order_index}</h2>
              <MathText text={q.prompt} />
              <form action="/admin/question-tags/save" method="post" className="grid gap-3">
                <input type="hidden" name="questionId" value={q.id} />
                <input type="hidden" name="moduleId" value={moduleId} />
                <label>
                  Skill
                  <input
                    className="field mt-2"
                    name="skill"
                    maxLength={160}
                    defaultValue={q.metadata?.skill ?? ""}
                  />
                </label>
                <label>
                  Curriculum objective
                  <input
                    className="field mt-2"
                    name="objective"
                    maxLength={300}
                    defaultValue={q.metadata?.objective ?? ""}
                  />
                </label>
                <button className="button-secondary">Save tags</button>
              </form>
            </article>
          ))
        )}
        <Link className="button-secondary" href="/admin">
          Admin Console
        </Link>
      </div>
    </AppShell>
  );
}
