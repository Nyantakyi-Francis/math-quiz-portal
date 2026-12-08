"use client";
import { useState } from "react";
import { QuizSession } from "@/components/quiz-session";
import type { RenderedLearnerQuizQuestion } from "@/lib/quiz/types";
export function ReviewerDemo({ questions }: { questions: RenderedLearnerQuizQuestion[] }) {
  const [view, setView] = useState<"learner" | "teacher">("learner");
  const [assigned, setAssigned] = useState(false);
  const [released, setReleased] = useState(false);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <button
          className="button-secondary"
          aria-pressed={view === "learner"}
          onClick={() => setView("learner")}
        >
          Learner view
        </button>
        <button
          className="button-secondary"
          aria-pressed={view === "teacher"}
          onClick={() => setView("teacher")}
        >
          Teacher view
        </button>
      </div>
      {view === "learner" ? (
        <QuizSession
          learnerId="synthetic-reviewer"
          moduleSlug="reviewer"
          moduleTitle="Elective Mathematics sample"
          questions={questions}
          demo
        />
      ) : (
        <div className="space-y-5">
          <section className="panel p-6 space-y-4">
            <h2 className="text-xl font-bold">Example teacher workspace</h2>
            <p>
              Synthetic class: Example elective mathematics. All figures below are fixed sample
              records, separate from your demo quiz.
            </p>
            <p>3 example learners · 3 submitted attempts · 1 learner without submitted work</p>
            <button
              className="button-primary"
              disabled={assigned}
              onClick={() => setAssigned(true)}
            >
              Assign sample module
            </button>
            {assigned ? (
              <div role="status" className="space-y-3">
                <p>
                  Sample assignment created in this demonstration only. Attempt limit: 1. Feedback:
                  teacher release.
                </p>
                <button
                  className="button-secondary"
                  disabled={released}
                  onClick={() => setReleased(true)}
                >
                  {released ? "Answers released in demo" : "Release sample feedback"}
                </button>
              </div>
            ) : null}
          </section>
          <section className="panel p-6 space-y-3">
            <h2 className="text-xl font-bold">Example follow-up report</h2>
            <ul className="space-y-3">
              <li>Learner A: latest score 67%; review submitted work.</li>
              <li>Learner B: latest score 100%.</li>
              <li>Learner C: no submitted work; check whether they could access the assignment.</li>
            </ul>
            <p>
              Linear equation sample: 2/3 correct; 1 unanswered. Indices sample: 1/3 correct; the
              common wrong choice was multiplying exponents.
            </p>
            <p className="text-sm">
              The 70% threshold is a reporting rule, not a diagnosis. Counts include repeated
              submissions and do not establish learning improvement.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
