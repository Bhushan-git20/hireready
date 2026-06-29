import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_BODY_BYTES = 50_000;
const JD_MIN_LENGTH = 10;
const JD_MAX_LENGTH = 8_000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function errorResponse(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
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

    const { jd_text, application_id } = body as {
      jd_text?: string;
      application_id?: string;
    };

    if (!jd_text || typeof jd_text !== "string") {
      return errorResponse("jd_text is required and must be a string", 400);
    }
    if (jd_text.trim().length < JD_MIN_LENGTH) {
      return errorResponse(`jd_text must be at least ${JD_MIN_LENGTH} characters`, 400);
    }
    if (jd_text.length > JD_MAX_LENGTH) {
      return errorResponse(`jd_text must not exceed ${JD_MAX_LENGTH} characters`, 400);
    }
    if (application_id !== undefined && application_id !== null && typeof application_id !== "string") {
      return errorResponse("application_id must be a string (UUID)", 400);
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

Generate exactly 6-8 questions. For each question, explain why it is asked, provide a framework to answer, customize an example answer based on the user's projects/skills/profile, and list 2-3 follow-up questions.
Return ONLY valid JSON in this exact structure:
{
  "questions": [
    {
      "question": "<question text>",
      "why_asked": "<1 sentence explanation>",
      "framework": "<brief bullet points on how the user should structure their thoughts>",
      "example_answer": "<personalized STAR framework answer matching user's profile>",
      "follow_ups": ["<follow-up 1>", "<follow-up 2>"]
    }
  ]
}

Ensure the answers are deeply personalized using the user's specific skills and projects. If no profile exists, write generic excellent examples.`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
        }),
      }
    );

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

    let parsedResult: Record<string, unknown>;
    try {
      parsedResult = JSON.parse(rawText);
    } catch {
      console.error("Failed to parse Gemini JSON output:", rawText.slice(0, 500));
      return errorResponse("AI returned an unparseable response. Please try again.", 502);
    }

    // Save star_questions to existing analysis record if application_id is provided
    if (application_id) {
      const { error: updateError } = await supabase
        .from("analyses")
        .update({ star_questions: (parsedResult as { questions?: unknown[] }).questions })
        .eq("user_id", user.id)
        .eq("application_id", application_id);

      if (updateError) console.error("Update analysis error:", updateError);
    }

    return new Response(JSON.stringify({ success: true, questions: (parsedResult as { questions?: unknown[] }).questions }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("interview-prep error:", err);
    return errorResponse("An unexpected error occurred. Please try again.", 500);
  }
});
