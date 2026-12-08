import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { classroomSession, classroomSetupMessage } from "@/lib/classroom/server";

export const dynamic = "force-dynamic";
export default async function ClassesPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await classroomSession();
  const { error: actionError } = await searchParams;
  const result = session
    ? await session.db.from("classes").select("id,name").order("created_at", { ascending: false })
    : null;
  const teacher = session?.role === "teacher";
  return (
    <AppShell
      title="Classes"
      description="Elective Mathematics classes and assigned practice."
      role={session?.role}
      userEmail={session?.user.email ?? null}
    >
      <div className="space-y-6">
        {actionError ? (
          <p role="alert" className="panel p-5">
            {actionError}
          </p>
        ) : null}
        {!session || result?.error ? (
          <p className="panel p-5">{classroomSetupMessage}</p>
        ) : (
          <>
            <section className="panel p-6 space-y-4">
              <h2 className="text-xl font-bold">{teacher ? "Create a class" : "Join a class"}</h2>
              {session.role === "admin" ? (
                <p>
                  Promote a teacher through the Admin Console. Teachers manage their own classes
                  separately from system administration.
                </p>
              ) : (
                <form
                  action="/classes/action"
                  method="post"
                  className="flex flex-wrap gap-3 items-end"
                >
                  <input type="hidden" name="action" value={teacher ? "create" : "join"} />
                  <label className="flex-1 min-w-0">
                    {teacher ? "Class name" : "Invitation code"}
                    <input
                      className="field mt-2"
                      name={teacher ? "name" : "code"}
                      required
                      maxLength={teacher ? 120 : 36}
                      autoComplete="off"
                    />
                  </label>
                  <button className="button-primary" type="submit">
                    {teacher ? "Create class" : "Join class"}
                  </button>
                </form>
              )}
              <p className="text-sm">
                Use the invitation code your teacher shares with you. This enrols you in a class; it
                does not provide research consent.
              </p>
            </section>
            <section className="grid gap-4 sm:grid-cols-2">
              {result?.data?.map((c) => (
                <Link className="panel p-6 font-bold" href={`/classes/${c.id}`} key={c.id}>
                  {c.name}
                </Link>
              ))}
            </section>
            {!result?.data?.length ? <p>No classes yet.</p> : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
