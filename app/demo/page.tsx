import Link from "next/link";
import { ReviewerDemo } from "@/components/reviewer-demo";
import { demoQuestions, demoOptionId } from "@/lib/demo/fixtures";
import { renderMathText } from "@/lib/math/render";
export const metadata = { title: "Reviewer demonstration | Math Quiz Portal" };
export default function DemoPage() {
  const questions = demoQuestions.map((q, i) => ({
    id: q.id,
    orderIndex: i,
    stimulus: null,
    renderedPrompt: renderMathText(q.prompt),
    options: q.options.map((text, n) => ({
      id: demoOptionId(i, n),
      orderIndex: n,
      renderedText: renderMathText(text)
    }))
  }));
  return (
    <main className="shell py-8 space-y-6">
      <Link className="button-secondary" href="/">
        Math Quiz Portal home
      </Link>
      <h1 className="text-3xl font-black">Reviewer demonstration</h1>
      <section className="panel p-6 space-y-3">
        <h2 className="text-xl font-bold">Synthetic data only</h2>
        <p>
          No account is required. This demonstration does not read or write the learner database.
          Teacher controls simulate the workflow; they do not create real classes or assignments.
        </p>
        <ol className="list-decimal pl-5 space-y-2">
          <li>Open a quiz, answer a question, then refresh and restore your draft.</li>
          <li>
            Submit to inspect the sample explanations. Try temporarily disconnecting the network
            after the quiz is open.
          </li>
          <li>Switch to Teacher view to assign a sample module and release feedback.</li>
        </ol>
        <p className="text-sm">
          This is a guided product sample, not evidence of classroom use or learning outcomes.
        </p>
      </section>
      <ReviewerDemo questions={questions} />
    </main>
  );
}
