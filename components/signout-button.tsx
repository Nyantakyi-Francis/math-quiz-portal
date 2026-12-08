"use client";
import { clearQuizDrafts } from "@/lib/quiz/drafts";
export function SignoutButton() {
  return (
    <form
      action="/auth/signout"
      method="post"
      onSubmit={() => {
        try {
          clearQuizDrafts(localStorage);
        } catch {}
      }}
    >
      <button className="button-primary" type="submit">
        Sign out
      </button>
    </form>
  );
}
