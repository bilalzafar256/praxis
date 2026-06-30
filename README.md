# Praxis

Text-only, candidate-facing interview practice for software engineers. See
[`docs/PRD.md`](docs/PRD.md) for the full product spec. This repo currently
implements **Phase 0 — Foundation**: manual auth, a styled dashboard, and a
production-grade logging/observability backbone.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 ·
Drizzle ORM + Neon Postgres · iron-session + bcryptjs · Vercel AI SDK +
`@ai-sdk/anthropic` · Inngest · Axiom + OpenTelemetry.

## Features (Phases 0–4)

- **Auth & foundation** — manual users, request-ID-traced structured logging.
- **Topic practice** — type a topic, run a graded session, get a per-answer report.
- **CV/JD intelligence** — upload a CV (PDF/DOCX/TXT) and paste/fetch a JD; the
  planner tailors questions to your projects and the role's stack.
- **Adaptive follow-ups** — a fast Haiku classifier probes strong/weak answers
  within a budget.
- **Async evaluation** — Inngest evaluates each answer and runs a JD gap analysis
  into a ranked study list; the report page polls while it runs.

## Prerequisites

- Node.js ≥ 20 and **pnpm** (`corepack enable`).
- A **Neon** Postgres database (region: Frankfurt / `eu-central-1`).

## Local setup

```bash
pnpm install
cp .env.example .env.local        # fill in DATABASE_URL, SESSION_PASSWORD, ANTHROPIC_API_KEY
pnpm db:migrate                   # create the tables
pnpm db:seed                      # seed the question bank + rubrics
pnpm user:create <username>       # create your first user (prompts for password)
pnpm dev                          # http://localhost:3000
```

`DATABASE_URL`, `SESSION_PASSWORD`, and `ANTHROPIC_API_KEY` are required for the
practice flows. Axiom keys are optional (logging falls back to the console).
Session evaluation runs **inline** by default; to run it asynchronously through
Inngest locally, start the dev server alongside the app:

```bash
pnpm dev:inngest                  # Inngest dev server (discovers /api/inngest)
```

Generate a session secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm dev` | Run the dev server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint |
| `pnpm db:generate` | Generate a new SQL migration from schema changes |
| `pnpm db:migrate` | Apply migrations (run as a pre-deploy step in prod) |
| `pnpm user:create <username>` | Create a user (no public signup by design) |

## Deployment (Vercel)

1. Push to GitHub.
2. Import the repo in Vercel (Next.js auto-detected).
3. Set the **Build Command** to `pnpm db:migrate && pnpm build`.
4. Add the environment variables from `.env.example` in Project → Settings.
5. The committed `vercel.json` pins the `fra1` (Frankfurt) region for EU data residency.
6. Create users with `pnpm user:create` pointed at the production `DATABASE_URL`.
