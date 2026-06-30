import { describe, it, expect } from "vitest";

const MAX_BODY_BYTES = 50_000;
const JD_MIN_LENGTH = 10;
const JD_MAX_LENGTH = 8_000;

interface ValidationResult {
  valid: boolean;
  error?: string;
  statusCode?: number;
}

interface RequestPayload {
  jd_text?: unknown;
}

export function validateInterviewPrepInput(
  body: RequestPayload | undefined,
  contentLength: number,
  contentType = "application/json"
): ValidationResult {
  if (!contentType.includes("application/json")) {
    return { valid: false, error: "Content-Type must be application/json", statusCode: 415 };
  }
  if (contentLength > MAX_BODY_BYTES) {
    return {
      valid: false,
      error: `Request body too large. Maximum ${MAX_BODY_BYTES} bytes allowed.`,
      statusCode: 413,
    };
  }

  const { jd_text } = body || {};

  if (!jd_text || typeof jd_text !== "string") {
    return { valid: false, error: "jd_text is required and must be a string", statusCode: 400 };
  }
  if (jd_text.trim().length < JD_MIN_LENGTH) {
    return { valid: false, error: `jd_text must be at least ${JD_MIN_LENGTH} characters`, statusCode: 400 };
  }
  if (jd_text.length > JD_MAX_LENGTH) {
    return { valid: false, error: `jd_text must not exceed ${JD_MAX_LENGTH} characters`, statusCode: 400 };
  }

  return { valid: true };
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

export function validateStarQuestionsResponse(payload: unknown): { valid: boolean; error?: string } {
  if (!payload || typeof payload !== "object") {
    return { valid: false, error: "AI response must be a JSON object." };
  }

  const rawQuestions = (payload as Record<string, unknown>).questions;
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    return { valid: false, error: "AI response did not include a non-empty questions array." };
  }

  for (let i = 0; i < rawQuestions.length; i++) {
    const item = rawQuestions[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") {
      return { valid: false, error: `Question #${i + 1} is malformed.` };
    }
    if (
      !isNonEmptyString(item.question) ||
      !isNonEmptyString(item.why_asked) ||
      !isNonEmptyString(item.framework) ||
      !isNonEmptyString(item.example_answer)
    ) {
      return { valid: false, error: `Question #${i + 1} is missing required fields.` };
    }
    if (!Array.isArray(item.follow_ups) || !item.follow_ups.every(isNonEmptyString)) {
      return { valid: false, error: `Question #${i + 1} has invalid follow_ups.` };
    }
  }

  return { valid: true };
}

describe("Interview Prep Edge Function Validation", () => {
  it("rejects non-JSON content types with 415", () => {
    const res = validateInterviewPrepInput({ jd_text: "Valid JD description" }, 100, "text/plain");
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(415);
  });

  it("rejects oversized request bodies with 413", () => {
    const res = validateInterviewPrepInput({ jd_text: "Valid JD description text here" }, 60_000);
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(413);
    expect(res.error).toContain("Request body too large");
  });

  it("rejects missing or non-string jd_text with 400", () => {
    const missing = validateInterviewPrepInput({}, 100);
    expect(missing.valid).toBe(false);
    expect(missing.statusCode).toBe(400);

    const nonString = validateInterviewPrepInput({ jd_text: 12345 }, 100);
    expect(nonString.valid).toBe(false);
    expect(nonString.statusCode).toBe(400);
  });

  it("rejects jd_text shorter than 10 characters", () => {
    const res = validateInterviewPrepInput({ jd_text: "short" }, 50);
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("at least 10 characters");
  });

  it("rejects jd_text exceeding 8000 characters", () => {
    const longText = "a".repeat(8001);
    const res = validateInterviewPrepInput({ jd_text: longText }, 9000);
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("must not exceed 8000 characters");
  });

  it("accepts valid JD input", () => {
    const res = validateInterviewPrepInput(
      { jd_text: "Seeking React & TypeScript Developer with PostgreSQL experience." },
      200
    );
    expect(res.valid).toBe(true);
  });
});

describe("Gemini STAR Response Schema Validation", () => {
  it("rejects empty or missing questions array", () => {
    expect(validateStarQuestionsResponse(null).valid).toBe(false);
    expect(validateStarQuestionsResponse({}).valid).toBe(false);
    expect(validateStarQuestionsResponse({ questions: [] }).valid).toBe(false);
  });

  it("rejects question items with missing required fields or invalid follow_ups", () => {
    const missingField = validateStarQuestionsResponse({
      questions: [
        {
          question: "Tell me about a bug you fixed.",
          why_asked: "Tests debugging.",
          framework: "Describe root cause.",
          example_answer: "",
          follow_ups: ["What tools did you use?"],
        },
      ],
    });
    expect(missingField.valid).toBe(false);

    const badFollowUps = validateStarQuestionsResponse({
      questions: [
        {
          question: "Tell me about a bug you fixed.",
          why_asked: "Tests debugging.",
          framework: "Describe root cause.",
          example_answer: "I isolated the race condition.",
          follow_ups: "Not an array",
        },
      ],
    });
    expect(badFollowUps.valid).toBe(false);
  });

  it("accepts a valid STAR questions payload", () => {
    const res = validateStarQuestionsResponse({
      questions: [
        {
          question: "Describe a time you improved API performance.",
          why_asked: "Evaluates backend optimization skills.",
          framework: "Situation -> Bottleneck -> Fix -> Measured result",
          example_answer: "In an academic project, I added database indexes to cut query time.",
          follow_ups: ["How did you measure latency?", "What tradeoffs were involved?"],
        },
      ],
    });
    expect(res.valid).toBe(true);
  });
});
