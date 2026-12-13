# IR Fitness System — Phase 3 Gemini AI setup

This package contains the updated existing Fitness app plus a secure Supabase Edge Function. The Gemini key is server-side only.

## Included
- Existing app files: `index.html`, `fitness.css`, `fitness.js`
- `supabase-config.js`: browser-safe Supabase URL + publishable/anon key placeholders
- `supabase/migrations/001_personal_trainer_ai.sql`: access, usage and plan-history tables
- `supabase/migrations/002_ai_fair_use_rate_limit.sql`: per-user request cooldown (no fixed daily app cap)
- `supabase/functions/personal-trainer/index.ts`: authenticated Gemini proxy, first-50 entitlement, fair-use cooldown and output validation
- `supabase/config.toml`: keeps JWT verification enabled

## 1. Supabase project
Use the **separate Supabase project created exclusively for Fitness**. Do not link this package to the Quiz Supabase project. Keep a backup before applying database migrations.

In the separate Fitness Supabase project, open Dashboard → SQL Editor and run these files in order:
1. `supabase/migrations/001_personal_trainer_ai.sql`
2. `supabase/migrations/002_ai_fair_use_rate_limit.sql`

The first 50 accounts created through this Fitness app (the sign-up flow tags them as Fitness members) receive permanent early access automatically. Existing accounts that predate this setup claim a place on their first AI request if a place remains. The database row lock prevents more than 50 claims. Accounts after those 50 are marked locked. Payment activation is deliberately not exposed to the browser; no checkout/payment provider is connected in this package.

## 2. Browser-safe project settings
Open `supabase-config.js` and replace:
- `YOUR_SUPABASE_PROJECT_URL` with Project URL
- `YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY` with the project's publishable key (or legacy anon key)

These are public browser values. Do not paste a service-role/secret key here.

## 3. Gemini secret
Create a separate Gemini API key for the Fitness project in Google's AI developer console. In the **separate Fitness Supabase project**, open Dashboard → Edge Functions → Secrets and add:
- `FITNESS_GEMINI_API_KEY` = your Fitness-only Gemini API key
- Optional: `GEMINI_MODEL` = `gemini-3.8-flash` (the function defaults to this model; change it only to a model available to your Gemini API project)

Do not put the Gemini key in HTML, JS, GitHub, screenshots, or chat. Supabase injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into the Edge Function environment; the function uses them server-side only.

## 4. Deploy the Edge Function
Install/use Supabase CLI on your computer, open a terminal in this `fitness` folder, then run:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy personal-trainer
```

The `supabase` folder in this package is already structured for the CLI. Keep `verify_jwt = true`.

## 5. Supabase Auth settings
In Supabase Dashboard → Authentication → URL Configuration, add your actual app origin to the allowed Site URL / Redirect URLs. For GitHub Pages, use the exact deployed site URL. For local testing, use your localhost origin. Enable email/password sign-in. If email confirmation is enabled, users must confirm their email before signing in.

## 6. Test
1. Host the app through GitHub Pages or a local web server (do not test auth by double-clicking the HTML as `file://`).
2. Open Personal Trainer.
3. Create an account or sign in.
4. Complete the assessment and generate a plan.
5. Confirm the Gemini schedule appears in Plan Workouts / Missions and completion still updates XP.
6. Test readiness adaptation. Pain or strong soreness returns a deterministic rest recommendation without asking Gemini.

## Access and usage safeguards
- First 50 AI users: permanent early access, granted on their first AI request.
- Later users: locked until a verified payment entitlement is added by a future server-side payment webhook/admin process. The browser cannot grant itself access.
- AI requests: one request per user every 10 seconds (fair-use cooldown); there is no fixed daily application cap. Google Gemini provider quotas and rate limits still apply.
- Plan generation is saved to `ir_ai_trainer_plans` on the server; current active workout state remains in the existing local app storage.
- Assessment details and readiness values are sent to the Gemini service through the Edge Function when the user requests generation/adaptation. Avoid entering private medical details. This is a general fitness planner, not medical care.

## Not included yet
- Payment checkout / payment webhooks for ₹99 / ₹199 options.
- Combat Academy purchase/access system.
- Full cloud sync of XP, missions and activity history across devices.
- Production abuse monitoring, advanced quotas and admin entitlement dashboard.

Do not publish the project until the SQL migration, Edge Function secrets, deployment and sign-in have been configured and tested.
