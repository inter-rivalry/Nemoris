INTER RIVALRY FITNESS SYSTEM — PHASE 3
Gemini AI Personal Trainer + Secure Supabase integration

Start with SETUP.md. Do not put Gemini API keys or Supabase service-role keys in browser files.


PHASE 3.1 CONFIGURATION UPDATE
- Fitness Gemini secret name: FITNESS_GEMINI_API_KEY (separate from the Quiz project).
- Run migrations 001 then 002 in the separate Fitness Supabase project.
- AI requests use a 10-second per-user cooldown, not an 8-per-day app limit. Gemini provider quotas still apply.
