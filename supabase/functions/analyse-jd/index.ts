import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_BODY_BYTES = 50_000; // 50 KB
const JD_MIN_LENGTH = 10;
const JD_MAX_LENGTH = 8_000;
const FIELD_MAX_LENGTH = 200;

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

  // Content-Type guard
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return errorResponse("Content-Type must be application/json", 415);
  }

  // Request size guard
  const contentLength = parseInt(req.headers.get("content-length") || "0", 10);
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse(`Request body too large. Maximum ${MAX_BODY_BYTES} bytes allowed.`, 413);
  }

  try {
    // Auth check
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

    const { jd_text, save_application, company, role } = body as {
      jd_text?: string;
      save_application?: boolean;
      company?: string;
      role?: string;
    };

    // Input validation
    if (!jd_text || typeof jd_text !== "string") {
      return errorResponse("jd_text is required and must be a string", 400);
    }
    if (jd_text.trim().length < JD_MIN_LENGTH) {
      return errorResponse(`jd_text must be at least ${JD_MIN_LENGTH} characters`, 400);
    }
    if (jd_text.length > JD_MAX_LENGTH) {
      return errorResponse(`jd_text must not exceed ${JD_MAX_LENGTH} characters`, 400);
    }
    if (company !== undefined && (typeof company !== "string" || company.length > FIELD_MAX_LENGTH)) {
      return errorResponse(`company must be a string under ${FIELD_MAX_LENGTH} characters`, 400);
    }
    if (role !== undefined && (typeof role !== "string" || role.length > FIELD_MAX_LENGTH)) {
      return errorResponse(`role must be a string under ${FIELD_MAX_LENGTH} characters`, 400);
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
      : "USER PROFILE: Not set up yet. Analyse the JD generally.";

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is not configured in environment secrets");
      return errorResponse("AI service is temporarily unavailable", 503);
    }

    const prompt = `You are a career advisor helping a fresher in India evaluate a job opportunity.

${profileContext}

JOB DESCRIPTION:
${jd_text.slice(0, 4000)}

Analyse this JD against the user's profile and return ONLY valid JSON in this exact structure:
{
  "fit_grade": "A" | "B" | "C" | "D" | "F",
  "fit_score": <number 0-100>,
  "should_apply": <boolean>,
  "recommendation": "<2-3 sentence honest recommendation>",
  "matching_skills": [
    { "skill": "<skill name>", "strength": "strong" | "moderate" | "weak" }
  ],
  "skill_gaps": [
    { "skill": "<missing skill>", "priority": "critical" | "important" | "nice-to-have", "weeks_to_learn": <number> }
  ],
  "role_summary": "<1 sentence: what this role actually does>",
  "red_flags": ["<any concerns about this JD>"],
  "apply_now": <boolean>,
  "upskill_first": <boolean>
}

Grade guide: A = 80%+ match, B = 60-79%, C = 40-59%, D = 20-39%, F = below 20%.
Be honest and specific. Do not be overly optimistic.`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errStatus = geminiRes.status;
      console.error(`Gemini API error: status=${errStatus}`);
      if (errStatus === 429) return errorResponse("AI rate limit reached. Please try again shortly.", 429);
      return errorResponse("AI analysis failed. Please try again.", 502);
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      console.error("Empty Gemini response:", JSON.stringify(geminiData).slice(0, 500));
      return errorResponse("AI returned an empty response. Please try again.", 502);
    }

    let analysis: Record<string, unknown>;
    try {
      analysis = JSON.parse(rawText);
    } catch {
      console.error("Failed to parse Gemini JSON output:", rawText.slice(0, 500));
      return errorResponse("AI returned an unparseable response. Please try again.", 502);
    }

    // Save to analyses table
    const { data: savedAnalysis, error: saveError } = await supabase
      .from("analyses")
      .insert({
        user_id: user.id,
        jd_text,
        fit_grade: analysis.fit_grade,
        fit_score: analysis.fit_score,
        recommendation: analysis.recommendation,
        skill_gaps: analysis.skill_gaps,
        matching_skills: analysis.matching_skills,
        star_questions: [],
        should_apply: analysis.should_apply,
      })
      .select()
      .single();

    if (saveError) console.error("Save error:", saveError);

    // Optionally save application
    if (save_application && company && role) {
      const { data: app } = await supabase
        .from("applications")
        .insert({
          user_id: user.id,
          company: (company as string).trim().slice(0, FIELD_MAX_LENGTH),
          role: (role as string).trim().slice(0, FIELD_MAX_LENGTH),
          jd_text,
          fit_grade: analysis.fit_grade,
          status: "applied",
        })
        .select()
        .single();

      if (app && savedAnalysis) {
        await supabase
          .from("analyses")
          .update({ application_id: app.id })
          .eq("id", savedAnalysis.id);
      }
    }

    return new Response(JSON.stringify({ success: true, analysis, analysis_id: savedAnalysis?.id }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("analyse-jd error:", err);
    return errorResponse("An unexpected error occurred. Please try again.", 500);
  }
});
