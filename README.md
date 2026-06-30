# HireReady

> **Know before you apply.** Free, open-source job application intelligence and interview preparation tool designed for engineering and MCA freshers in India.

**🌐 [Live Demo](https://hireready.vercel.app) | 💼 [Portfolio](https://bhushanam-portfolio.vercel.app)**

![HireReady Dashboard](screenshot.png)

HireReady helps engineering and MCA students make informed career decisions. It evaluates job descriptions against their custom skills context, identifies technical and behavioral gaps, generates STAR interview answers, tracks application stages, and analyzes recurring rejection patterns.

---

## 📝 What I Built

The initial commit was scaffolded using [Lovable.dev](https://lovable.dev), which generated the React + Vite + shadcn/ui boilerplate, routing skeleton, and base UI component library (50+ shadcn primitives). Early commits also imported config from `career-ops`, a previous personal experiment of mine under the same GitHub account.

**Everything from commit `fff7fd7` onward is my original work**, including:

- The entire 4-module application architecture (JD Analyser, Interview Prep, Application Tracker, Rejection Analyser)
- Three Supabase Deno Edge Functions with Gemini 2.5 Flash integration
- Custom terminal-inspired dark UI design system (not Lovable's default theme)
- PostgreSQL schema with enforced per-user access using RLS policies
- All AI prompt engineering (STAR framework generation, fit grading, rejection pattern analysis)
- Authentication flow, profile system, and application state machine

The Lovable scaffold provided the starting point; the domain logic, AI integration, database design, edge functions, and visual identity are entirely mine.

---

## 🏗️ Architecture Diagram

```mermaid
graph TD
    A[Client UI - React/Vite] --> B[Supabase Auth]
    A --> C[Supabase PostgreSQL DB]
    A --> D[Supabase Edge Functions]
    D --> E[Gemini 2.5 Flash AI API]
    C --> D
```

---


## ⚡ Key Capabilities

*   **Custom Developer Profile Configuration** — Set up your academic background (CGPA, graduation year), target positions, detailed projects summaries, and paste your raw resume text once.
*   **Job Description (JD) Analyser** — Paste any job description to get an honest **A-F fit grade**, weighted match score (0-100), explicit "Should Apply" advice, missing skill priorities, weeks to upskill, and direct red flags.
*   **Tailored STAR Interview Prep** — Generates customized **STAR** (Situation, Task, Action, Result) behavioral questions and fully custom example answers written specifically using your own projects (like MindCare) and skills.
*   **Staged Application Tracker** — Track every company role applied to, view active analytics, change application states (Applied, Assessment, Interview, Offer, Ghosted, Rejected), and read historic AI reports.
*   **AI Rejection Pattern scan** — Gathers and parses your applications context (requires 5+) to reveal recurrent patterns, structural action items, and suggest matching strategy pivots.

---

## 📸 Core Modules Walkthrough

### 1. Job Description (JD) Analyser
Evaluates target job postings against developer profile parameters via Gemini 2.5 Flash, generating A–F fit grades, match coefficient, missing skill priorities, and honest application advice.
![JD Analyser](docs/screenshots/01-jd-analyser.png)

### 2. Tailored STAR Interview Prep
Generates customized behavioral and technical interview questions in Situation-Task-Action-Result format, embedding your actual projects and skills into exemplar responses.
![STAR Interview Prep](docs/screenshots/02-interview-prep.png)

### 3. Staged Application Tracker
Central registry to manage application statuses (Applied, Assessment, Interview, Offer, Rejected, Ghosted), track pipeline conversion rates, and audit archived AI analyses.
![Application Tracker](docs/screenshots/03-application-tracker.png)

### 4. AI Rejection Pattern Scan
Parses historic applications (requires 5+ entries) to diagnose systemic failure modes, skill deficit clusters, and recommended strategic role pivots.
![Rejection Pattern Analyser](docs/screenshots/04-rejection-analyser.png)

---

## 🔍 Example Walkthrough (Anonymized)

**1. Pasted Job Description**
- **Company:** `Acme Cloud Labs (India)` | **Role:** `Associate Software Engineer`
- **JD Snippet:** *"Hiring 2026 CS/MCA graduates with React, TypeScript, REST APIs, and PostgreSQL experience. Bonus: Docker, CI/CD, and cloud deployment."*
- **Profile Context Used:** Skills (`React`, `TypeScript`, `Python`, `PostgreSQL`), academic projects, and resume text.

**2. Generated Fit Report (`analyse-jd` Edge Function)**
- **Fit Grade:** `B` (`76%` match) — **Should Apply:** `Yes`
- **Role Summary:** Entry-level full-stack role building React/TypeScript interfaces backed by PostgreSQL services.
- **Matching Skills:** `React` (strong), `TypeScript` (strong), `PostgreSQL` (moderate)
- **Skill Gaps:** `Docker` (`important`, `2` weeks to learn), `CI/CD` (`nice-to-have`, `1` week to learn)
- **Recommendation:** *"Strong core frontend and database overlap. Apply now while spending 1–2 weeks containerizing an existing project with Docker to cover the primary gap."*

**3. Saved Application (`applications` + `analyses` tables)**
- With **"Automatically stage application to tracker on complete"** checked, `analyse-jd` inserts the report into `analyses` and creates a linked row in `applications` (`company: "Acme Cloud Labs (India)"`, `role: "Associate Software Engineer"`, `fit_grade: "B"`, `status: "applied"`), updating `analyses.application_id` so the full AI report remains viewable from the **Application Tracker**.

---

## 🛠️ Technology Stack

*   **Frontend UI:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui.
*   **Typography:** headings loaded in `Clash Display` + paragraphs/body loaded in `DM Sans`.
*   **Aesthetics:** Modern, terminal-inspired dark tech background (`#0A0A0F`), sharp corners (`border-radius: 0px`), electric green primary accents (`#00FF88`), subtle scanline overlays, and custom glows.
*   **Backend Database:** Supabase (Auth, PostgreSQL relational engine, Edge Functions).
*   **Artificial Intelligence:** Google Gemini 2.5 Flash (securely requested strictly via Deno Edge Functions).

---

## 🚀 Quick Setup

### 1. Database and Environment Configuration
Copy the `.env.example` configurations to your local `.env`:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

> **Note:** The `VITE_SUPABASE_ANON_KEY` is a [public key by Supabase design](https://supabase.com/docs/guides/api/api-keys) — it is safe to include in client-side code. Enforced per-user access with RLS policies protects table data, not the anon key. The Gemini API key is stored server-side only via `supabase secrets set` and is never exposed to the client.

### 2. Database Schema Execution
Apply the migrations **in order** on a fresh Supabase database via the SQL Editor (or `supabase db push`):

1. `supabase/migrations/001_hireready_schema.sql` — Creates `profiles`, `applications`, `analyses`, triggers, and initial RLS.
   > **Warning:** `001_hireready_schema.sql` starts with `drop table if exists public.analyses, public.applications, public.profiles cascade;` — only run it on a fresh database or when you intend to wipe existing tables.
2. `supabase/migrations/002_rls_hardening.sql` — Replaces the broad `for all` policies with explicit per-operation (`select`, `insert`, `update`, `delete`) RLS policies.

### 3. Deploy Edge Functions & Secrets
Set your Google Gemini API key inside your Supabase project secrets:
```bash
supabase secrets set GEMINI_API_KEY=your_gemini_api_key_here
```
Deploy the Edge Functions to Deno:
```bash
supabase functions deploy analyse-jd
supabase functions deploy interview-prep
supabase functions deploy rejection-analyse
```

### 4. Running Locally
Install local package dependencies and launch the Vite development server:
```bash
npm install
npm run dev
```

---

## 👤 Built By
**Bhushan Damisetti** — MCA Graduate (2026), Vignan's Institute of Information Technology.  
**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Supabase (Auth, PostgreSQL, Edge Functions), Google Gemini 2.5 Flash.
