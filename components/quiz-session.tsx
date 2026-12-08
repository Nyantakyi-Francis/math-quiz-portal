"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { QuizRunner } from "@/components/quiz-runner";
import { draftKey, parseDraft, type QuizDraft } from "@/lib/quiz/drafts";
import type { RenderedLearnerQuizQuestion } from "@/lib/quiz/types";
const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function QuizSession({
  learnerId,
  moduleSlug,
  moduleTitle,
  questions,
  assignmentId = null,
  feedbackLabel = "Answers and explanations are available after submission.",
  demo = false
}: {
  learnerId: string;
  moduleSlug: string;
  moduleTitle: string;
  questions: RenderedLearnerQuizQuestion[];
  assignmentId?: string | null;
  feedbackLabel?: string;
  demo?: boolean;
}) {
  const ready = useSyncExternalStore(subscribeHydration, clientReady, serverReady);
  const [active, setActive] = useState<QuizDraft | null>(null);
  const [saved, setSaved] = useState<QuizDraft | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [online, setOnline] = useState(true);
  const [storageWarning, setStorageWarning] = useState("");
  const key = draftKey(learnerId, moduleSlug, assignmentId);
  const sessionUrl = `${demo ? "/api/demo" : "/api"}/modules/${moduleSlug}/session`;
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (!active || completed) return;
    const interrupt = () => {
      navigator.sendBeacon(
        sessionUrl,
        new Blob(
          [
            JSON.stringify({
              id: active.id,
              assignmentId,
              action: "interrupt"
            })
          ],
          { type: "application/json" }
        )
      );
    };
    window.addEventListener("pagehide", interrupt);
    return () => window.removeEventListener("pagehide", interrupt);
  }, [active, sessionUrl, assignmentId, completed]);
  function persist(draft: QuizDraft) {
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      setStorageWarning("");
    } catch {
      setStorageWarning(
        "This browser cannot save a draft. Keep this tab open; your answers will not survive a refresh."
      );
    }
  }
  async function activate(draft: QuizDraft, action = "start") {
    setBusy(true);
    setMessage("");
    setOnline(navigator.onLine);
    try {
      const response = await fetch(sessionUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: draft.id, assignmentId, action })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to start quiz.");
      persist(draft);
      setSaved(null);
      setCompleted(false);
      setActive(draft);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to connect. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function fresh() {
    void activate({
      version: 1,
      id: crypto.randomUUID(),
      updatedAt: Date.now(),
      answers: {},
      locked: false
    });
  }
  function open() {
    try {
      const raw = localStorage.getItem(key);
      const draft = parseDraft(raw, questions);
      if (draft) {
        setSaved(draft);
        return;
      }
      if (raw) {
        localStorage.removeItem(key);
        setMessage(
          "The saved draft expired or no longer matches these questions. Start a new attempt."
        );
        return;
      }
    } catch {
      setStorageWarning("Draft storage is unavailable on this browser.");
    }
    fresh();
  }
  async function discard() {
    const draft = active ?? saved;
    if (draft) {
      setBusy(true);
      try {
        const response = await fetch(sessionUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: draft.id,
            assignmentId,
            action: "abandon"
          })
        });
        if (!response.ok) {
          const body = await response.json();
          throw new Error(body.error ?? "Unable to discard session.");
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Reconnect before discarding.");
        setBusy(false);
        return;
      }
    }
    try {
      localStorage.removeItem(key);
    } catch {}
    setActive(null);
    setSaved(null);
    setMessage("Draft discarded. You can start another attempt.");
    setBusy(false);
  }
  function complete() {
    try {
      localStorage.removeItem(key);
    } catch {}
    setCompleted(true);
    setMessage("Submission saved. The local draft has been cleared.");
  }
  return (
    <div className="space-y-5">
      <section className="panel p-6 space-y-3">
        <h2 className="text-xl font-bold">{assignmentId ? "Assigned assessment" : "Practice"}</h2>
        <p>{feedbackLabel}</p>
        <p className="text-sm">
          Drafts stay in this browser for up to seven days and are separated by account and
          assignment. Sign out on shared devices to clear saved drafts. A connection is required to
          start and submit; an already open quiz can retain your answers during a connection loss.
        </p>
        <p role="status" aria-live="polite">
          {online
            ? "Connection available"
            : "Offline: answers stay on this device. Reconnect before submitting."}{" "}
          {message}
        </p>
        {storageWarning ? <p role="alert">{storageWarning}</p> : null}
        {!active && !saved ? (
          <button className="button-primary" disabled={busy || !ready} onClick={open}>
            {busy ? "Opening…" : "Start or resume quiz"}
          </button>
        ) : null}
        {saved ? (
          <div className="space-y-3">
            <p>A saved draft was found for this account. Restore it only if it is yours.</p>
            <button
              className="button-primary"
              disabled={busy}
              onClick={() => void activate(saved, "resume")}
            >
              Restore my draft
            </button>
          </div>
        ) : null}
        {!completed && (active || saved) ? (
          <button className="button-secondary" disabled={busy} onClick={() => void discard()}>
            Discard draft / start again
          </button>
        ) : null}
      </section>
      {active ? (
        <QuizRunner
          key={active.id}
          demo={demo}
          moduleSlug={moduleSlug}
          moduleTitle={moduleTitle}
          questions={questions}
          sessionId={active.id}
          initialDraft={active}
          onDraftChange={persist}
          onComplete={complete}
          onReset={() => {
            setActive(null);
            setSaved(null);
          }}
          feedbackLabel={feedbackLabel}
        />
      ) : null}
    </div>
  );
}
