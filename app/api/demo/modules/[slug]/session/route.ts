import { NextResponse } from "next/server";
import { isUuid } from "@/lib/http/validation";
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if ((await params).slug !== "reviewer")
    return NextResponse.json({ error: "Demo not found" }, { status: 404 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (
    !body ||
    !isUuid(body.id) ||
    !["start", "resume", "interrupt", "abandon"].includes(body.action)
  )
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  return NextResponse.json(
    { id: body.id, startedAt: new Date().toISOString(), status: "demo" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
