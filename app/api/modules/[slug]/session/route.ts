import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/http/validation";
import { friendlyClassroomError } from "@/lib/classroom/server";
import { isDraftModule } from "@/lib/data/module-status";
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (isDraftModule(slug))
    return NextResponse.json({ error: "This module is under review." }, { status: 400 });
  const db = await createSupabaseServerClient();
  if (!db) return NextResponse.json({ error: "Quiz sessions are unavailable." }, { status: 503 });
  const {
    data: { user }
  } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (
    !body ||
    !isUuid(body.id) ||
    !["start", "resume", "interrupt", "abandon"].includes(body.action) ||
    (body.assignmentId != null && !isUuid(body.assignmentId))
  )
    return NextResponse.json({ error: "Invalid session." }, { status: 400 });
  const { data, error } = await db.rpc("quiz_session_action", {
    p_id: body.id,
    p_slug: slug,
    p_assignment: body.assignmentId ?? null,
    p_action: body.action
  });
  if (error)
    return NextResponse.json({ error: friendlyClassroomError(error.message) }, { status: 400 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
