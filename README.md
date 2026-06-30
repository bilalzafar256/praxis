# Praxis

Text-only, candidate-facing interview practice for software engineers. See
[`docs/PRD.md`](docs/PRD.md) for the full product spec. This repo currently
implements **Phase 0 — Foundation**: manual auth, a styled dashboard, and a
production-grade logging/observability backbone.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 ·
Drizzle ORM + Neon Postgres · iron-session + bcryptjs · Axiom + OpenTelemetry.

## Prerequisites

- Node.js ≥ 20 and **pnpm** (`corepack enable`).
- A **Neon** Postgres database (region: Frankfurt / `eu-central-1`).

## Local setup

```bash
pnpm install
cp .env.example .env.local        # then fill in DATABASE_URL + SESSION_PASSWORD
pnpm db:migrate                   # create the tables
pnpm user:create <username>       # create your first user (prompts for password)
pnpm dev                          # http://localhost:3000
```

Only `DATABASE_URL` and `SESSION_PASSWORD` are required to run locally. Axiom and
Anthropic keys are optional — logging falls back to the console when Axiom is
unset, and no LLM calls happen in Phase 0.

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
