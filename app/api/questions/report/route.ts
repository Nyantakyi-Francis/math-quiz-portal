import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/http/validation";
import { friendlyClassroomError } from "@/lib/classroom/server";
export async function POST(request: Request) {
  const db = await createSupabaseServerClient();
  if (!db) return NextResponse.json({ error: "Reporting is unavailable." }, { status: 503 });
  const {
    data: { user }
  } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (
    !body ||
    !isUuid(body.questionId) ||
    typeof body.details !== "string" ||
    body.details.trim().length < 10 ||
    body.details.length > 2000
  )
    return NextResponse.json(
      { error: "Describe the problem in 10 to 2,000 characters." },
      { status: 400 }
    );
  const { error } = await db.rpc("report_question", {
    p_question: body.questionId,
    p_details: body.details
  });
  return error
    ? NextResponse.json({ error: friendlyClassroomError(error.message) }, { status: 400 })
    : NextResponse.json({ ok: true });
}
