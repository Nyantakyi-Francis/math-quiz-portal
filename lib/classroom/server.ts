import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function classroomSession() {
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const {
    data: { user }
  } = await db.auth.getUser();
  if (!user) redirect("/login?next=/classes");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  return { db, user, role: String(profile?.role ?? "learner") };
}

export const classroomSetupMessage =
  "Classrooms are not available yet. The administrator needs to apply the classroom database migration.";

export function friendlyClassroomError(message: string) {
  const allowed = [
    "Teacher access required",
    "Class access denied",
    "Invitation not found",
    "Only learner accounts can join",
    "Module unavailable",
    "Assignment not found",
    "Assignment access denied",
    "Assignment attempt limit reached",
    "Session unavailable",
    "Session not found",
    "This session was discarded",
    "Questions changed; discard the draft and start again",
    "This session was discarded; start again",
    "Please wait before sending more reports",
    "Question unavailable",
    "Question bank requires review",
    "Invalid question or option"
  ];
  return (
    allowed.find((value) => message.includes(value)) ??
    "Unable to complete this action. Please try again or contact the administrator."
  );
}
