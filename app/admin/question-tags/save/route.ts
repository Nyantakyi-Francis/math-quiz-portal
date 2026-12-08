import { NextResponse } from "next/server";
import { classroomSession } from "@/lib/classroom/server";
import { isUuid } from "@/lib/http/validation";
export async function POST(request: Request) {
  const session = await classroomSession();
  if (!session || session.role !== "admin")
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  const form = await request.formData();
  const questionId = String(form.get("questionId") ?? ""),
    moduleId = String(form.get("moduleId") ?? ""),
    skill = String(form.get("skill") ?? "").trim(),
    objective = String(form.get("objective") ?? "").trim();
  const url = new URL("/admin/question-tags", request.url);
  if (isUuid(moduleId)) url.searchParams.set("module", moduleId);
  if (!isUuid(questionId) || !isUuid(moduleId) || skill.length > 160 || objective.length > 300) {
    url.searchParams.set("error", "Choose valid tags and a question.");
    return NextResponse.redirect(url, 303);
  }
  const { data, error: readError } = await session.db
    .from("questions")
    .select("metadata")
    .eq("id", questionId)
    .eq("module_id", moduleId)
    .single();
  if (readError || !data) {
    url.searchParams.set("error", "Question not found.");
    return NextResponse.redirect(url, 303);
  }
  const { error } = await session.db
    .from("questions")
    .update({
      metadata: {
        ...data.metadata,
        skill: skill || null,
        objective: objective || null
      }
    })
    .eq("id", questionId)
    .eq("module_id", moduleId);
  url.searchParams.set(
    error ? "error" : "saved",
    error ? "Unable to save these tags. Confirm the database migration is installed." : "1"
  );
  return NextResponse.redirect(url, 303);
}
