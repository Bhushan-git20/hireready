import { describe, it, expect } from "vitest";

const MAX_BODY_BYTES = 50_000;
const JD_MIN_LENGTH = 10;
const JD_MAX_LENGTH = 8_000;
const FIELD_MAX_LENGTH = 200;

interface ValidationResult {
  valid: boolean;
  error?: string;
  statusCode?: number;
}

interface RequestPayload {
  jd_text?: unknown;
  company?: unknown;
  role?: unknown;
}

export function validateAnalyseJdInput(body: RequestPayload | undefined, contentLength: number): ValidationResult {
  if (contentLength > MAX_BODY_BYTES) {
    return {
      valid: false,
      error: `Request body too large. Maximum ${MAX_BODY_BYTES} bytes allowed.`,
      statusCode: 413,
    };
  }

  const { jd_text, company, role } = body || {};

  if (!jd_text || typeof jd_text !== "string") {
    return { valid: false, error: "jd_text is required and must be a string", statusCode: 400 };
  }
  if (jd_text.trim().length < JD_MIN_LENGTH) {
    return { valid: false, error: `jd_text must be at least ${JD_MIN_LENGTH} characters`, statusCode: 400 };
  }
  if (jd_text.length > JD_MAX_LENGTH) {
    return { valid: false, error: `jd_text must not exceed ${JD_MAX_LENGTH} characters`, statusCode: 400 };
  }
  if (company !== undefined && (typeof company !== "string" || company.length > FIELD_MAX_LENGTH)) {
    return { valid: false, error: `company must be a string under ${FIELD_MAX_LENGTH} characters`, statusCode: 400 };
  }
  if (role !== undefined && (typeof role !== "string" || role.length > FIELD_MAX_LENGTH)) {
    return { valid: false, error: `role must be a string under ${FIELD_MAX_LENGTH} characters`, statusCode: 400 };
  }

  return { valid: true };
}

export function validateRejectionAnalyseCount(applicationsCount: number): ValidationResult {
  if (applicationsCount < 5) {
    return {
      valid: false,
      error: `Minimum of 5 applications required for rejection pattern analysis. You currently have ${applicationsCount}.`,
      statusCode: 400,
    };
  }
  return { valid: true };
}

describe("Edge Function Input Validation", () => {
  it("rejects oversized request bodies with 413", () => {
    const res = validateAnalyseJdInput({ jd_text: "Valid JD description text here" }, 60_000);
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(413);
    expect(res.error).toContain("Request body too large");
  });

  it("rejects missing or non-string jd_text with 400", () => {
    const missing = validateAnalyseJdInput({}, 100);
    expect(missing.valid).toBe(false);
    expect(missing.statusCode).toBe(400);

    const nonString = validateAnalyseJdInput({ jd_text: 12345 }, 100);
    expect(nonString.valid).toBe(false);
    expect(nonString.statusCode).toBe(400);
  });

  it("rejects jd_text shorter than 10 characters", () => {
    const res = validateAnalyseJdInput({ jd_text: "short" }, 50);
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("at least 10 characters");
  });

  it("rejects jd_text exceeding maximum 8000 characters", () => {
    const longText = "a".repeat(8001);
    const res = validateAnalyseJdInput({ jd_text: longText }, 9000);
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("must not exceed 8000 characters");
  });

  it("rejects company name exceeding max characters", () => {
    const res = validateAnalyseJdInput(
      { jd_text: "Valid software engineering role requirements.", company: "A".repeat(201) },
      300
    );
    expect(res.valid).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(res.error).toContain("company must be a string under 200 characters");
  });

  it("accepts valid JD input within parameters", () => {
    const res = validateAnalyseJdInput(
      {
        jd_text: "Seeking React & TypeScript Developer with Supabase knowledge.",
        company: "Tech Corp",
        role: "Frontend Engineer",
      },
      200
    );
    expect(res.valid).toBe(true);
    expect(res.error).toBeUndefined();
  });

  it("rejects rejection analysis if under 5 applications", () => {
    const underLimit = validateRejectionAnalyseCount(3);
    expect(underLimit.valid).toBe(false);
    expect(underLimit.statusCode).toBe(400);
    expect(underLimit.error).toContain("Minimum of 5 applications required");

    const exactLimit = validateRejectionAnalyseCount(5);
    expect(exactLimit.valid).toBe(true);
  });
});
