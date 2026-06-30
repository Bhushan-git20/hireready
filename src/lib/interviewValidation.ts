export interface QuestionItem {
  question: string;
  why_asked: string;
  framework: string;
  example_answer: string;
  follow_ups: string[];
}

export function isValidQuestionList(raw: unknown): raw is QuestionItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return false;
  return raw.every((item) => {
    if (!item || typeof item !== "object") return false;
    const q = item as Record<string, unknown>;
    return (
      typeof q.question === "string" && q.question.trim().length > 0 &&
      typeof q.why_asked === "string" && q.why_asked.trim().length > 0 &&
      typeof q.framework === "string" && q.framework.trim().length > 0 &&
      typeof q.example_answer === "string" && q.example_answer.trim().length > 0 &&
      Array.isArray(q.follow_ups) &&
      q.follow_ups.every((f) => typeof f === "string" && f.trim().length > 0)
    );
  });
}
