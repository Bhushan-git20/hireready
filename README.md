# HireReady

> **Know before you apply.** Focused AI Interview Preparation and Job Application Tracking platform for engineering and MCA graduates.

**🌐 [Live Demo](https://hireready.vercel.app) | 💼 [Portfolio](https://bhushanam-portfolio.vercel.app)**

HireReady is a three-part career preparation tool built with React, TypeScript, Supabase, and Google Gemini 2.5 Flash:
1. **AI Interview Preparation** — Generates STAR-format behavioral and technical questions tailored to a pasted job description and your developer profile, with schema-validated output and clear example-template labels.
2. **Job Application Tracker** — Full CRUD pipeline to stage applications, update statuses (`Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`, `Ghosted`), edit notes/dates, and view live status counts.
3. **Developer Profile** — Central configuration for academics, target roles, skills, projects, and resume text used to contextualize interview prep.

---

## 📝 What I Built

The initial commit was scaffolded using [Lovable.dev](https://lovable.dev), which generated the React + Vite + shadcn/ui boilerplate and base UI primitives. Early commits also imported TypeScript config from `career-ops`, a previous personal experiment under the same GitHub account.

**Everything from commit `fff7fd7` onward is my original work**, including:

- The 3-module application architecture (Interview Prep, Application Tracker, Developer Profile)
- Hardened Supabase Deno Edge Function (`interview-prep`) with Gemini 2.5 Flash integration, input size guards, timeout handling, and strict JSON schema validation
- Custom terminal-inspired dark UI design system
- PostgreSQL schema with idempotent migrations and enforced per-user access using Row-Level Security (RLS) policies
- Authentication flow, profile completeness tracking, and Vitest + React Testing Library test suite

---

## 🏗️ Architecture Diagram

```mermaid
graph TD
    A[Client UI - React/Vite] --> B[Supabase Auth]
    A --> C[Supabase PostgreSQL DB + RLS]
    A --> D[Supabase Edge Function: interview-prep]
    D --> E[Gemini 2.5 Flash AI API]
    C --> D
```

---

## 📸 Core Modules

### 1. AI Interview Preparation
Generates 6–8 STAR (Situation, Task, Action, Result) questions from a pasted job description or a saved application in your tracker. All AI-generated STAR answers are validated against a strict JSON schema and explicitly labeled as practice example templates rather than verified personal experience.
![STAR Interview Prep](docs/screenshots/02-interview-prep.png)

### 2. Job Application Tracker
Full CRUD registry to create, edit, filter/update status (`applied`, `assessment`, `interview`, `offer`, `rejected`, `ghosted`), attach notes, and delete applications, with real-time summary counters computed directly from your stored records.
![Application Tracker](docs/screenshots/03-application-tracker.png)

### 3. Developer Profile
Stores your academic background, target roles, skills inventory, project summaries, and resume text to personalize STAR interview preparation.

---

## 🔍 Example Walkthrough (Anonymized)

1. **Configure Profile** — Add skills (`React`, `TypeScript`, `PostgreSQL`) and project summaries in **Profile**.
2. **Stage an Application** — In **Application Tracker**, add `Acme Cloud Labs` — `Associate Software Engineer` with status `applied` and paste the job description.
3. **Prepare for Interviews** — In **Interview Prep**, select `Acme Cloud Labs — Associate Software Engineer` (or paste a JD), click **Generate Interview Prep**, and review the schema-validated STAR questions, answer frameworks, example templates, and follow-ups.

---

## 🛠️ Technology Stack

*   **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui
*   **Backend & Database:** Supabase (Auth, PostgreSQL, Row-Level Security, Deno Edge Functions)
*   **AI:** Google Gemini 2.5 Flash (server-side only via `interview-prep` Edge Function)
*   **Testing & CI:** Vitest, React Testing Library, ESLint, GitHub Actions

---

## 🚀 Quick Setup

### 1. Environment Configuration
Copy `.env.example` to `.env`:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

> **Note:** `VITE_SUPABASE_ANON_KEY` is a [public key by Supabase design](https://supabase.com/docs/guides/api/api-keys) — it is safe to include in client-side code. Enforced per-user access with RLS policies protects table data, not the anon key. `GEMINI_API_KEY` is stored server-side only via `supabase secrets set`.

### 2. Database Schema Execution
Apply the migrations **in order** via the Supabase SQL Editor (or `supabase db push`):

1. `supabase/migrations/001_hireready_schema.sql` — Idempotently creates `profiles`, `applications`, triggers, and initial RLS (`CREATE TABLE IF NOT EXISTS`, preserving existing data).
2. `supabase/migrations/002_rls_hardening.sql` — Replaces broad `for all` policies with explicit per-operation (`select`, `insert`, `update`, `delete`) RLS policies.

### 3. Deploy Edge Function & Secrets
```bash
supabase secrets set GEMINI_API_KEY=your_gemini_api_key_here
supabase functions deploy interview-prep
```

### 4. Running Locally & Testing
```bash
npm install
npm run dev
```

Run verification checks:
```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

To run the live Supabase RLS isolation integration test (`src/test/rls-isolation.test.ts`), set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `TEST_USER_A_EMAIL`, `TEST_USER_A_PASSWORD`, `TEST_USER_B_EMAIL`, and `TEST_USER_B_PASSWORD` in your environment before running `npm test`.

---

## 👤 Built By
**Bhushan Damisetti** — MCA Graduate (2026), Vignan's Institute of Information Technology.  
**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Supabase (Auth, PostgreSQL, Edge Functions), Google Gemini 2.5 Flash.
