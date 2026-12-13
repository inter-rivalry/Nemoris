import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
const REQUEST_COOLDOWN_SECONDS = 10;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function cleanText(value: unknown, max = 300): string {
  return String(value ?? "").replace(/[<>]/g, "").trim().slice(0, max);
}
function safeProfile(raw: any) {
  const days = Array.isArray(raw?.days) ? raw.days.filter((d: string) => DAYS.includes(d)) : [];
  if (days.length < 2 || days.length > 5) throw new Error("Choose 2–5 training days.");
  const equipment = ["bodyweight", "weights", "both"].includes(raw?.equipment) ? raw.equipment : "bodyweight";
  const goal = ["general", "strength", "endurance", "mobility", "sports"].includes(raw?.goal) ? raw.goal : "general";
  const experience = ["beginner", "intermediate", "advanced"].includes(raw?.experience) ? raw.experience : "beginner";
  return {
    experience, goal, equipment,
    duration: Math.max(20, Math.min(60, Number(raw?.duration) || 30)),
    preferredTime: cleanText(raw?.time, 20), startTime: cleanText(raw?.start, 10),
    days, pushAbility: cleanText(raw?.push, 20),
    equipmentDetails: cleanText(raw?.equipmentDetails, 120),
    movementsToAvoid: cleanText(raw?.limitations, 240),
  };
}
function safeRecentActivity(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-12).map((a: any) => ({
    title: cleanText(a?.title, 80), kind: cleanText(a?.kind, 24), date: cleanText(a?.date, 12),
  }));
}
function validatePlan(plan: any, expectedDays: string[]) {
  if (!plan || !Array.isArray(plan.sessions) || plan.sessions.length !== expectedDays.length) {
    throw new Error("AI returned an incomplete schedule. Please try again.");
  }
  const sessions = plan.sessions.map((session: any) => {
    const day = DAYS.includes(session?.day) ? session.day : "";
    if (!expectedDays.includes(day) || !Array.isArray(session?.items)) throw new Error("AI returned an invalid session.");
    const items = session.items.slice(0, 5).map((item: any) => {
      const name = cleanText(item?.name, 90);
      if (!name) throw new Error("AI returned an unnamed exercise.");
      return {
        name,
        sets: Math.max(1, Math.min(3, Number(item?.sets) || 2)),
        reps: cleanText(item?.reps || "comfortable range", 32),
        restSeconds: Math.max(30, Math.min(180, Number(item?.restSeconds) || 60)),
        instructions: cleanText(item?.instructions, 140),
      };
    });
    if (items.length < 3) throw new Error("AI returned too few exercises for a session.");
    return { day, focus: cleanText(session?.focus || "GENERAL FITNESS", 50), title: cleanText(session?.title || `${day} workout`, 80), items };
  });
  if (new Set(sessions.map((s: any) => s.day)).size !== expectedDays.length || expectedDays.some(d => !sessions.some((s: any) => s.day === d))) {
    throw new Error("AI schedule days did not match your selected days.");
  }
  return {
    planName: cleanText(plan.planName || "Gemini Personal Training Plan", 80),
    summary: cleanText(plan.summary || "A gradual plan based on your assessment.", 260),
    sessions: expectedDays.map(d => sessions.find((s: any) => s.day === d)),
    safetyNote: cleanText(plan.safetyNote || "Use comfortable effort and allow recovery.", 240),
  };
}
async function callGemini(prompt: string) {
  const key = Deno.env.get("FITNESS_GEMINI_API_KEY");
  if (!key) throw new Error("Gemini API key is not configured on the server.");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: "You are a cautious general-fitness planning assistant. You are not a doctor or physiotherapist. Do not diagnose, prescribe treatment, encourage pain tolerance, maximal effort, extreme volume, rapid body changes, or unsafe exercise. Respect limitations. If pain, unusual symptoms, or strong soreness is reported, recommend rest and qualified guidance. Output only valid JSON requested by the user." }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.25, responseMimeType: "application/json", maxOutputTokens: 3500 },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Gemini request failed (${response.status}).`;
    throw new Error(message.slice(0, 260));
  }
  const text = payload?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
  if (!text) throw new Error("Gemini returned an empty response.");
  try { return JSON.parse(text); }
  catch { throw new Error("Gemini returned an unreadable plan. Please try again."); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return json({ ok: false, error: "Supabase server configuration is incomplete." }, 500);
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!jwt) return json({ ok: false, error: "Sign in to use Personal Trainer." }, 401);

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: authError } = await admin.auth.getUser(jwt);
    if (authError || !userData?.user) return json({ ok: false, error: "Your session is invalid. Please sign in again." }, 401);
    const userId = userData.user.id;
    const body = await req.json();
    if (body?.mode !== "generate_plan" && body?.mode !== "adapt_session") {
      return json({ ok: false, error: "Unknown Personal Trainer action." }, 400);
    }
    const checkedProfile = safeProfile(body?.profile || {});

    const claim = await admin.rpc("ir_claim_ai_trainer_access", { p_user_id: userId });
    if (claim.error) throw new Error("AI access check failed. Run the included SQL migration first.");
    const access = Array.isArray(claim.data) ? claim.data[0] : claim.data;
    if (!access || access.status !== "active") {
      return json({ ok: false, error: "The first 50 permanent AI Trainer places have been claimed. Paid access is not enabled in this build.", access: access || { status: "locked" } }, 403);
    }

    const rateLimit = await admin.rpc("ir_check_ai_trainer_rate_limit", {
      p_user_id: userId,
      p_cooldown_seconds: REQUEST_COOLDOWN_SECONDS,
    });
    if (rateLimit.error) throw new Error("AI fair-use check failed. Run the included SQL migrations first.");
    if (rateLimit.data !== true) {
      return json({ ok: false, error: "Please wait a few seconds before sending another AI request." }, 429);
    }

    if (body?.mode === "adapt_session") {
      const readiness = body?.readiness || {};
      if (readiness.feeling === "pain" || readiness.soreness === "high") {
        return json({ ok: true, access, adaptation: { recommendation: "rest", message: "Choose rest today. Avoid movements that cause pain or unusual symptoms. If symptoms persist or concern you, speak with a qualified health professional or trusted adult." } });
      }
      const profile = checkedProfile;
      const prompt = `Return JSON only with keys recommendation (normal, lighter, or rest) and message (string).\nAssess this non-medical readiness check-in and give a cautious, short suggestion. Never diagnose. Never encourage making up missed training.\nProfile: ${JSON.stringify({goal:profile.goal,experience:profile.experience,duration:profile.duration})}\nReadiness: ${JSON.stringify(readiness)}\nRecent activity: ${JSON.stringify(safeRecentActivity(body?.recentActivity))}\nIf energy is low or soreness is noticeable, recommend lighter or rest. Keep message under 55 words.`;
      const adaptation = await callGemini(prompt);
      const recommendation = ["normal", "lighter", "rest"].includes(adaptation?.recommendation) ? adaptation.recommendation : "lighter";
      return json({ ok: true, access, adaptation: { recommendation, message: cleanText(adaptation?.message || "Choose a comfortable level of activity and take recovery when needed.", 260) } });
    }

    const profile = checkedProfile;
    const progress = body?.progress || {};
    const prompt = `Create a practical weekly exercise schedule. Return JSON only in this exact shape: {"planName":"string","summary":"string","safetyNote":"string","sessions":[{"day":"Mon","focus":"string","title":"string","items":[{"name":"string","sets":2,"reps":"6-10 comfortable reps","restSeconds":60,"instructions":"short cue"}]}]}.\nUse exactly these days, once each and in this order: ${JSON.stringify(profile.days)}. Include 3 to 5 exercises per selected day. Fit the session into about ${profile.duration} minutes including warm-up/cool-down.\nUser assessment: ${JSON.stringify(profile)}\nRecent progress (context only): ${JSON.stringify({level:progress.level,rank:progress.rank,completedSessions:progress.completedSessions,recentActivity:safeRecentActivity(progress.recentActivity)})}\nRules: Respect movementsToAvoid. If limitations are unclear, choose simpler alternatives and tell user to seek qualified guidance for pain/injury concerns. Choose low-risk general fitness movements only. No maximal lifts, no extreme endurance targets, no combat or weapon-related drills, no training through pain, no medical claims. For beginner/returning users use 1-2 sets and comfortable ranges; for all users cap sets at 3 and keep intensity moderate. Include warm-up and cool-down in the plan. Weighted options must be light, controlled and use equipment the user actually has. If an equipment detail is missing, do not assume specialized equipment. Do not create a plan that trains the same muscle group hard on consecutive selected days. Keep instructions concise. Do not mention weight loss or appearance goals.`;
    const rawPlan = await callGemini(prompt);
    const plan = validatePlan(rawPlan, profile.days);
    const { error: saveError } = await admin.from("ir_ai_trainer_plans").insert({ user_id: userId, plan_json: plan });
    if (saveError) console.error("Plan history save failed:", saveError.message);
    return json({ ok: true, access, plan });
  } catch (error) {
    console.error("personal-trainer error:", error);
    return json({ ok: false, error: error instanceof Error ? error.message : "Unexpected AI service error." }, 400);
  }
});
