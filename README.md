# Math Quiz Portal

Math Quiz Portal is a branded Elective Mathematics learning portal by Nyantakyi Francis. It combines topic-based quizzes, protected learner accounts, server-side scoring, score history, structured explanations, authenticated learning resources, and admin messaging.

The current product contains 19 quiz modules and 790 authored questions with explanations. Learners sign up, confirm their email, log in, practise by module, submit answers to a trusted server route, and review their results after scoring. Admin users can monitor recent learners and attempts, send announcements, manage learner roles, and reply to messages.

## Product Highlights

- Branded learner portal for Elective Mathematics.
- 790 questions across 19 modules.
- Authenticated learner and admin areas.
- Server-side quiz scoring so answer keys are not exposed before submission.
- Post-submission explanations, correct answers, selected answers, and misconception feedback.
- Learner dashboard with recommendations, score history, messages, and progress analytics.
- Admin console for recent learners, recent performance, announcements, direct messages, and role management.
- Protected PDF resource library with 19 study packs served through authenticated app routes.
- PWA assets and offline fallback page.
- Supabase schema with row-level security policies for profiles, quiz data, attempts, messages, and admin-only answer data.

## Tech Stack

- Next.js App Router
- React and TypeScript
- Supabase Auth and Postgres
- Tailwind CSS
- KaTeX for mathematical notation
- Vitest and ESLint

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create an environment file:

   ```bash
   copy .env.example .env.local
   ```

3. Fill in the required values:

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SITE_URL=http://localhost:3000`

4. Apply the database schema in Supabase:

   - Run `supabase/schema.sql`
   - Run `supabase/seed.sql`
   - Run `supabase/20261207_classrooms.sql` once, after the base schema.
     Existing installations apply this migration without rerunning the base schema.
     The new application requires this migration before release.

5. Import quiz modules:

   ```bash
   npm run import:all-modules -- --replace
   ```

6. Optional: create synthetic reviewer data:

   ```bash
   npm run demo:reviewer-data
   ```

7. Start the app:

   ```bash
   npm run dev
   ```

8. Open:

   ```text
   http://localhost:3000
   ```

## Scheduled database check

`.github/workflows/supabase-health.yml` reads at most one module ID through
the Supabase database API daily at 00:17, 06:17, 12:17, and 18:17 UTC (Ghana time).
It does not write data. Existing row-level security remains in force; anonymous
reads can return an empty array, which is a successful database response.

The GitHub Actions repository secrets `SUPABASE_HEALTH_URL` and
`SUPABASE_HEALTH_ANON_KEY` must contain the Supabase project URL and public anon
key respectively. Never use the service-role key for this check.
The workflow must be on the default branch. Run it manually from GitHub Actions
using **Supabase database health > Run workflow** to verify the configuration.

This is a best-effort way to generate database activity on Supabase Free, not
a guarantee against pausing. Resume an already-paused project in Supabase first.
GitHub disables schedules in public repositories after 60 days without repository
activity; re-enable the workflow if that happens. Check failed-run notifications.

## Admin account

After creating the first account, set that account's `profiles.role` to `admin` in Supabase. Once one admin exists, the Admin Console can promote or demote other users through the role-management controls.

Administrators can also promote a user to `teacher`. Teachers use **Classes** to
create a class, share its invitation code and assign published modules. Learners
join from **Classes**. Teachers can inspect their own class's assigned work and
release held answer feedback. Scores are always visible after submission.
Invitations enrol learners; they are not research consent.

## Reviewer demo and classroom upgrade

Open `/demo` for an account-free walkthrough using synthetic questions and
sample teacher reports. It does not access the production database.

Quizzes now start a server session, save browser drafts by account and assignment,
and reuse the session ID for safe submission retries. The portal Sign out control
clears local drafts. A network connection is required to start and submit; this
is not full offline quiz delivery. New attempts retain answer-review snapshots.
Reviewer screenshots and a guided walkthrough are in `docs/SCREENSHOTS_AND_WALKTHROUGH.txt`.
Question reports are available in the Admin Console. The importer blocks
`--replace` for modules with recorded attempts to protect historical answers.

Practice progress and rule-based recommendations exclude assigned work; see
Classes for assignment history. The 70% threshold is a reporting rule, not a
validated mastery measure. See `ENGINEERING_AND_EVALUATION.txt` for architecture,
limits, content metadata, and a usability protocol awaiting participant evaluation.

Do not commit `.env.local` or service-role credentials. `.env.example` is the only environment file intended for source control.

## Resource Protection

PDF study packs are stored outside `public/` under `resources/`. The resource library links to `/api/resources/[slug]`, where the app checks the Supabase session before streaming the PDF. Do not move protected PDFs back into `public/`, because files in `public/` can be fetched directly by anyone with the URL.

## Content Rights

Quiz questions and explanations should be authored practice content aligned to WASSCE mathematics topics. Local Aki-Ola books may be used as private source material for topic and skill alignment, but the books, copied pages, copied question text, answer keys, and copied diagrams must not be placed online. Review every protected PDF pack before release to confirm that the project owns the material or has permission to distribute it.

## Validation

Use the combined check before packaging or deployment:

```bash
npm run check
```

Useful individual commands:

```bash
npm run typecheck
npm run lint
npm test -- --run
npm run build
```
