import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_BODY_BYTES = 50_000;
const JD_MIN_LENGTH = 10;
const JD_MAX_LENGTH = 8_000;
const GEMINI_TIMEOUT_MS = 25_000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface StarQuestion {
  question: string;
  why_asked: string;
  framework: string;
  example_answer: string;
  follow_ups: string[];
}

function errorResponse(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

function validateStarQuestionsResponse(
  payload: unknown
): { valid: true; questions: StarQuestion[] } | { valid: false; error: string } {
  if (!payload || typeof payload !== "object") {
    return { valid: false, error: "AI response must be a JSON object." };
  }

  const rawQuestions = (payload as Record<string, unknown>).questions;
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    return { valid: false, error: "AI response did not include a non-empty questions array." };
  }

  const validated: StarQuestion[] = [];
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

    validated.push({
      question: item.question.trim(),
      why_asked: item.why_asked.trim(),
      framework: item.framework.trim(),
      example_answer: item.example_answer.trim(),
      follow_ups: item.follow_ups.map((f) => f.trim()),
    });
  }

  return { valid: true, questions: validated };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return errorResponse("Content-Type must be application/json", 415);
  }

  const contentLength = parseInt(req.headers.get("content-length") || "0", 10);
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse(`Request body too large. Maximum ${MAX_BODY_BYTES} bytes allowed.`, 413);
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return errorResponse("Unauthorized", 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return errorResponse("Unauthorized", 401);

    // Parse and validate body
    let body: Record<string, unknown>;
    try {
      const rawBody = await req.text();
      if (rawBody.length > MAX_BODY_BYTES) {
        return errorResponse(`Request body too large. Maximum ${MAX_BODY_BYTES} bytes allowed.`, 413);
      }
      body = JSON.parse(rawBody);
    } catch {
      return errorResponse("Invalid JSON body", 400);
    }

    const { jd_text } = body as { jd_text?: string };

    if (!jd_text || typeof jd_text !== "string") {
      return errorResponse("jd_text is required and must be a string", 400);
    }
    if (jd_text.trim().length < JD_MIN_LENGTH) {
      return errorResponse(`jd_text must be at least ${JD_MIN_LENGTH} characters`, 400);
    }
    if (jd_text.length > JD_MAX_LENGTH) {
      return errorResponse(`jd_text must not exceed ${JD_MAX_LENGTH} characters`, 400);
    }

    // Fetch user profile for context
    const { data: profile } = await supabase
      .from("profiles")
      .select("skills, experience_text, projects_text, resume_text, target_roles, cgpa")
      .eq("user_id", user.id)
      .single();

    const hasProfile = profile && (profile.skills?.length > 0 || profile.experience_text);

    const profileContext = hasProfile
      ? `
USER PROFILE:
Skills: ${profile.skills?.join(", ") || "Not specified"}
Experience: ${profile.experience_text || "Not specified"}
Projects: ${profile.projects_text || "Not specified"}
Target Roles: ${profile.target_roles?.join(", ") || "Not specified"}
CGPA: ${profile.cgpa || "Not specified"}
Resume: ${profile.resume_text ? profile.resume_text.slice(0, 2000) : "Not provided"}
`
      : "USER PROFILE: Not set up yet.";

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is not configured in environment secrets");
      return errorResponse("AI service is temporarily unavailable", 503);
    }

    const prompt = `You are an elite technical and behavioral interviewer in India. Generate 6-8 STAR format (Situation, Task, Action, Result) interview questions customized for the following Job Description and user's profile.

${profileContext}

JOB DESCRIPTION:
${jd_text.slice(0, 4000)}

Generate exactly 6-8 questions. For each question, explain why it is asked, provide a framework to answer, write an illustrative example STAR answer inspired by the user's skills/projects (clearly as an example template, without fabricating verified metrics), and list 2-3 follow-up questions.
Return ONLY valid JSON in this exact structure:
{
  "questions": [
    {
      "question": "<question text>",
      "why_asked": "<1 sentence explanation>",
      "framework": "<brief bullet points on how the user should structure their thoughts>",
      "example_answer": "<illustrative STAR example template based on user's profile>",
      "follow_ups": ["<follow-up 1>", "<follow-up 2>"]
    }
  ]
}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    let geminiRes: Response;
    try {
      geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
          }),
        }
      );
    } catch (fetchErr) {
      if (fetchErr instanceof DOMException && fetchErr.name === "AbortError") {
        console.error("Gemini API request timed out");
        return errorResponse("AI request timed out. Please try again.", 504);
      }
      console.error("Gemini fetch error:", fetchErr);
      return errorResponse("Failed to reach AI service. Please try again.", 502);
    } finally {
      clearTimeout(timeoutId);
    }

    if (!geminiRes.ok) {
      const errStatus = geminiRes.status;
      console.error(`Gemini API error: status=${errStatus}`);
      if (errStatus === 429) return errorResponse("AI rate limit reached. Please try again shortly.", 429);
      return errorResponse("AI interview prep failed. Please try again.", 502);
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      console.error("Empty Gemini response:", JSON.stringify(geminiData).slice(0, 500));
      return errorResponse("AI returned an empty response. Please try again.", 502);
    }

    let parsedResult: unknown;
    try {
      parsedResult = JSON.parse(rawText);
    } catch {
      console.error("Failed to parse Gemini JSON output:", rawText.slice(0, 500));
      return errorResponse("AI returned an unparseable response. Please try again.", 502);
    }

    const validation = validateStarQuestionsResponse(parsedResult);
    if (!validation.valid) {
      console.error("Gemini response failed schema validation:", validation.error);
      return errorResponse(`AI response validation failed: ${validation.error}`, 502);
    }

    return new Response(JSON.stringify({ success: true, questions: validation.questions }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("interview-prep error:", err);
    return errorResponse("An unexpected error occurred. Please try again.", 500);
  }
});
