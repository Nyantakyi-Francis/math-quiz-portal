export type QuizDraft = {
  version: 1;
  id: string;
  updatedAt: number;
  answers: Record<string, string>;
  locked: boolean;
};
export const draftPrefix = "math-quiz:draft:v1:";
export function draftKey(learnerId: string, moduleSlug: string, assignmentId: string | null) {
  return `${draftPrefix}${learnerId}:${moduleSlug}:${assignmentId ?? "practice"}`;
}
export function parseDraft(
  raw: string | null,
  questions: { id: string; options: { id: string }[] }[],
  now = Date.now()
): QuizDraft | null {
  try {
    const d = JSON.parse(raw ?? "null");
    if (
      !d ||
      d.version !== 1 ||
      typeof d.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(d.id) ||
      typeof d.updatedAt !== "number" ||
      d.updatedAt > now ||
      now - d.updatedAt > 7 * 86400000 ||
      typeof d.locked !== "boolean" ||
      !d.answers ||
      typeof d.answers !== "object" ||
      Array.isArray(d.answers)
    )
      return null;
    for (const [questionId, optionId] of Object.entries(d.answers))
      if (!questions.some((q) => q.id === questionId && q.options.some((o) => o.id === optionId)))
        return null;
    return d as QuizDraft;
  } catch {
    return null;
  }
}
export function clearQuizDrafts(storage: Storage) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key?.startsWith(draftPrefix)) storage.removeItem(key);
  }
}
