"use client";
import { useState } from "react";
export function QuestionReport({ questionId }: { questionId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState("");
  async function submit() {
    if (details.trim().length < 10) {
      setMessage("Describe the problem in at least 10 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/questions/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, details })
      });
      const body = await response.json();
      setMessage(
        response.ok
          ? "Report sent for administrator review."
          : (body.error ?? "Unable to send report.")
      );
    } catch {
      setMessage("Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-5 text-sm">
      <summary className="cursor-pointer underline">Report a problem with this question</summary>
      <div className="mt-3 space-y-3">
        <label>
          What needs checking?
          <textarea
            className="field mt-2"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={2000}
          />
        </label>
        <button
          type="button"
          onClick={() => void submit()}
          className="button-secondary"
          disabled={busy}
        >
          Send report
        </button>
        <p role="status">{message}</p>
      </div>
    </details>
  );
}
