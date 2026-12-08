import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { classroomSession } from "@/lib/classroom/server";
export const dynamic = "force-dynamic";
export default async function QuestionReportsPage() {
  const session = await classroomSession();
  if (!session || session.role !== "admin") notFound();
  const { data, error } = await session.db
    .from("question_reports")
    .select("id,question_id,details,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <AppShell
      title="Question reports"
      description="Latest 100 learner reports for content review."
      role="admin"
      userEmail={session.user.email ?? null}
    >
      <div className="space-y-4">
        {error ? (
          <p role="alert">
            Reports are unavailable. Confirm the classroom migration has been applied.
          </p>
        ) : !data?.length ? (
          <p>No reports yet.</p>
        ) : (
          data.map((r) => (
            <article className="panel p-6 space-y-2" key={r.id}>
              <p className="break-all text-sm">Question: {r.question_id ?? "Removed question"}</p>
              <p className="whitespace-pre-wrap">{r.details}</p>
              <p className="text-sm">
                {new Date(r.created_at).toLocaleDateString("en-GB", {
                  timeZone: "Africa/Accra"
                })}
              </p>
            </article>
          ))
        )}
      </div>
    </AppShell>
  );
}
