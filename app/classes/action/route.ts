import { NextResponse } from "next/server";
import { classroomSession, friendlyClassroomError } from "@/lib/classroom/server";
import { isUuid } from "@/lib/http/validation";

export async function POST(request: Request) {
  const session = await classroomSession();
  const form = await request.formData();
  const action = String(form.get("action") ?? "");
  const values = Object.fromEntries([...form.entries()].filter(([key]) => key !== "action"));
  const classId = String(values.classId ?? "");
  const target = new URL(isUuid(classId) ? `/classes/${classId}` : "/classes", request.url);
  function back(error: string) {
    target.searchParams.set("error", error);
    return NextResponse.redirect(target, 303);
  }
  if (!session) return back("Classrooms are not configured yet.");
  if (!["join", "create", "assign", "release", "rotate"].includes(action))
    return back("Choose a valid action.");
  if (action === "join" && !isUuid(String(values.code ?? "")))
    return back("Enter the invitation code supplied by your teacher.");
  if (["create", "assign"].includes(action)) {
    const title = String(values[action === "create" ? "name" : "title"] ?? "").trim();
    if (!title || title.length > 120) return back("Enter a name of up to 120 characters.");
  }
  if (["assign", "release", "rotate"].includes(action) && !isUuid(classId))
    return back("Choose a valid class.");
  if (
    action === "assign" &&
    (!isUuid(String(values.moduleId ?? "")) ||
      !["immediate", "teacher_release"].includes(String(values.feedback)) ||
      !/^(10|[1-9])$/.test(String(values.limit)))
  )
    return back("Choose a module, feedback rule and an attempt limit from 1 to 10.");
  if (action === "release" && !isUuid(String(values.assignmentId ?? "")))
    return back("Choose a valid assignment.");
  const { data, error } = await session.db.rpc("classroom_action", {
    p_action: action,
    p_values: values
  });
  if (error) return back(friendlyClassroomError(error.message));
  return NextResponse.redirect(
    new URL(`/classes/${action === "create" || action === "join" ? data : classId}`, request.url),
    303
  );
}
