# Interview Practice MVP — Product Requirements Document

**Owner:** Bilal
**Status:** Draft v1 — text-only MVP
**Last updated:** June 30, 2026

---

## 🎯 Vision & scope lock

**Why this matters:** Every line of code in this product needs to serve one specific user moment — a software engineer in Denmark sitting down before an interview, wanting 25 focused minutes of practice that feels closer to a real interview than a textbook quiz. Everything in this PRD exists to protect that moment.

The product is a text-only, candidate-facing interview practice tool. Two entry doors: upload a CV and paste a JD to get a tailored session, or type a topic string ("Senior React", "Node.js backend mid-level") for ad-hoc practice. Each session runs a fixed core of questions with adaptive follow-up probes on weak or interesting answers, then produces a per-answer rubric breakdown, an overall session score, and — when the session is long enough to give meaningful signal — a JD gap analysis pointing the user at what to study next.

Scope for V1 is generalist software engineering only: frontend, backend, and fullstack roles spanning React, Vue, Node.js, Python, SQL, and basic system design. Other software disciplines (data, DevOps, mobile, embedded, security, ML) are explicitly out of scope until V1 has retention signal. Voice is parked for V2. The hobby framing is deliberate — there is no PMF chase, no growth instrumentation theatre, no premature monetisation. The goal is a product that you and a small invited group find genuinely useful, built to a production-grade engineering bar because that's where the satisfaction lives.

---

## 🔐 Authentication — manual provisioning

**Why this matters:** Public sign-up is the GDPR amplifier. Without it, the regulatory and operational surface collapses by an order of magnitude. There is no account-creation flow to defend against bots, no forgotten-password flow to maintain, no email verification pipeline, no data-subject access requests from people you didn't invite. You retain full control over who exists in the system, which lines up cleanly with running this as a hobby and inviting friends and your own circle.

The implementation is intentionally minimal. A `users` table holds `id`, `username`, `password_hash`, `role`, `created_at`, `last_login_at`. A CLI script (`pnpm user:create <username>`) prompts for a password, hashes with bcrypt (cost factor 12), inserts the row. The login endpoint reads username and password, verifies the hash with `bcrypt.compare`, then issues a signed encrypted session cookie via `iron-session`. The cookie is httpOnly, secure, sameSite=lax, with a 30-day rolling expiry. Middleware on protected routes reads the cookie, attaches the user to the request context, and rejects unauthenticated traffic with a redirect to `/login`. No JWTs, no refresh tokens, no OAuth flows, no third-party identity provider — the entire auth layer is contained in roughly 200 lines across one library file, one middleware file, and one CLI script.

The login UI is a single screen with username, password, and submit. Failed logins are rate-limited at five attempts per username per 15 minutes via a tiny in-memory counter (or a Neon table row if you want it to survive cold starts — for hobby scale, in-memory is fine). There is no password reset by design; if a user forgets, you reset it for them via the CLI. This is acceptable at this scale and avoids an entire class of vulnerabilities.

---

## 📦 Tech stack — curated from existing dependencies

**Why this matters:** Your other project has a generous dependency footprint, and pulling all of it in by default creates noise — unused packages clutter the import landscape, slow installs, expand the supply-chain surface, and make the codebase harder for both you and Claude Code to reason about. Every package on this list has a specific job in this product. Everything not on this list is deliberately excluded.

**Runtime and framework.** Next.js 16 with the App Router, React 19, TypeScript in strict mode. Tailwind CSS v4 via `@tailwindcss/postcss`. Deployed on Vercel with the Frankfurt region pinned for EU data residency.

**AI layer.** `ai` (Vercel AI SDK 6) for the streaming abstraction, `@ai-sdk/anthropic` as the only model provider for V1 — keeping the provider list to one until you have reason to compare. `@ai-sdk/react` for the `useChat` hook on the client. Drop the OpenAI and Google providers — adding them is a one-line change later if you ever benchmark.

**Database and persistence.** `@neondatabase/serverless` as the driver, `drizzle-orm` as the query builder and schema definition, `drizzle-kit` (dev dep) for migrations. Neon project pinned to the Frankfurt region.

**Background work.** `inngest` for the post-session evaluation fan-out. Inngest's developer ergonomics on serverless are unmatched for the kind of multi-step durable workflow this product needs, and you already use it elsewhere.

**Authentication.** `iron-session` plus `bcryptjs`. Both are tiny, focused, and have no third-party service dependency. Clerk is removed from this stack.

**Document parsing.** `pdf-parse` for PDF CVs, `mammoth` for DOCX CVs. Both are mature, work in Node.js serverless functions, and cover 95% of real CVs.

**Validation.** `zod` for every external boundary — API request bodies, LLM structured outputs, environment variables, parsed CV extractions.

**UI primitives.** The Radix packages you actually need for this product: `@radix-ui/react-dialog` (for modals like the CV preview), `@radix-ui/react-dropdown-menu` (user menu), `@radix-ui/react-label`, `@radix-ui/react-popover`, `@radix-ui/react-scroll-area` (transcript scroll), `@radix-ui/react-separator`, `@radix-ui/react-slot`, `@radix-ui/react-tabs` (session report tabs), `@radix-ui/react-toast`, `@radix-ui/react-tooltip`. Skip `avatar` (manual users have no avatars in V1).

**Styling utilities.** `class-variance-authority`, `clsx`, `tailwind-merge`. Standard trio for variant-driven components.

**Iconography and motion.** `lucide-react` for icons. `framer-motion` for the small set of animations that make this feel like a crafted product rather than a CRUD form — page transitions, message arrival, score reveal animation on the report page.

**Markdown rendering.** `react-markdown` and `remark-gfm` for rendering the AI's questions and the evaluator's feedback (both are markdown-rich content).

**Observability.** `@axiomhq/js`, `@axiomhq/logging`, `@axiomhq/nextjs` for structured logging. The OpenTelemetry stack (`@opentelemetry/api`, `@opentelemetry/exporter-trace-otlp-http`, `@opentelemetry/resources`, `@opentelemetry/sdk-trace-node`, `@opentelemetry/semantic-conventions`) for distributed tracing exported to Axiom's OTLP endpoint.

**Explicitly dropped.** `@clerk/nextjs` (replaced by manual auth), `@ai-sdk/google` and `@ai-sdk/openai` and `openai` (Anthropic-only for V1), `@arcjet/next` (overkill for invite-only hobby; revisit if you ever make signup public), `@vercel/analytics` and `@vercel/speed-insights` (decided against third-party analytics), `xlsx` (no spreadsheet workflows), `@radix-ui/react-avatar` (no avatars yet).

---

## 🪵 Logging and observability architecture

**Why this matters:** You asked for "master prod app" logging. The substance behind that phrase is the ability to answer three classes of question fast: *what happened to this specific request* (debugging), *what does the system do at the aggregate* (behavior), and *what is each piece costing me in time and money* (operations). A serious logging architecture pre-decides where each of those answers comes from so you don't have to grep through unstructured strings six months in.

The architecture has three layers, each with a single clear purpose.

**Layer one — structured application logs to Axiom.** A single `logger` utility wraps `@axiomhq/logging` and is imported everywhere. Every log line is a structured object with `timestamp`, `level`, `message`, `request_id`, `user_id`, `session_id`, `component`, and arbitrary structured fields. The `request_id` is generated by middleware on every incoming request and propagated through every downstream call using Node's `AsyncLocalStorage` — this is the single most important piece of the logging design because it lets you stitch together every log line that belongs to one user action, even across Inngest steps and LLM calls. Log levels are used semantically: `debug` for verbose flow tracing (off in prod), `info` for normal lifecycle (request received, session created, question generated), `warn` for unexpected but recoverable situations (LLM retry, slow query), `error` for caught exceptions, `fatal` for unrecoverable state. No `console.log` anywhere in the codebase except the CLI scripts — enforced by ESLint rule.

**Layer two — distributed tracing via OpenTelemetry to Axiom.** Initialized once at process start via `instrumentation.ts`. HTTP request spans are automatic via the Next.js instrumentation. Database queries are instrumented through a Drizzle logger hook that opens a span per query with `db.statement`, `db.system=postgresql`, and the query duration. LLM calls are wrapped in a `withLLMSpan` helper that records `llm.model`, `llm.purpose` (e.g., `question_generation`, `answer_classification`, `rubric_evaluation`), `llm.input_tokens`, `llm.output_tokens`, `llm.cost_usd`, `llm.latency_ms`, and `llm.prompt_template_version`. Inngest function spans are automatic via the SDK. The end result is a single trace timeline per request that shows every DB query, every LLM call, and every async hop with timings.

**Layer three — domain events table in Postgres.** A lightweight `events` table holds business events only: `id`, `user_id`, `event_name`, `properties_jsonb`, `created_at`. Server actions write to it directly. The events that matter for understanding product behavior — `session_started`, `question_answered`, `follow_up_triggered`, `session_completed`, `evaluation_viewed`, `cv_uploaded`, `jd_provided` — go here, not into Axiom. This separation matters: Axiom is for debugging and operational analysis (high cardinality, time-series), Postgres events are for product questions you'll answer with SQL ("how many sessions did this user complete this week", "which question topics drive the most follow-ups"). The data is queryable from a tiny `/admin` route gated by the user `role` flag.

**LLM cost and call tracking.** A separate `llm_invocations` table records every LLM call with `id`, `user_id`, `session_id`, `purpose`, `model`, `input_tokens`, `output_tokens`, `cost_usd`, `latency_ms`, `prompt_template_id`, `success`, `error_message`, `created_at`. This is the table you query when you want to know "what's a session costing me on average" or "which prompt template is the slowest" or "did the new evaluator prompt drive cost up". It's also the foundation of any future paywall calibration.

**Error handling discipline.** Every API route handler and every Inngest function wraps its body in try/catch. Caught errors are logged with full structured context including the request ID and serialized error properties. Errors are then re-thrown so the framework can return the correct HTTP status. Inngest retries are visible in both the Inngest dashboard and Axiom — same request ID, different attempt number.

---

## 🗄️ Database architecture — production conventions

**Why this matters:** Schema decisions are the hardest to reverse. A schema designed for "hobby scrappy" calcifies into technical debt by month three; a schema designed for production gives you decades of room to grow without becoming over-engineered now. The conventions below add ten minutes to each table definition and save ten hours per future schema migration.

**Identifiers and types.** All primary keys are UUIDs generated server-side via `crypto.randomUUID()`. Auto-increment integers leak information about scale and create migration friction across environments. Every table has `id`, `created_at`, `updated_at` columns set automatically through Drizzle defaults and triggers. Soft deletes use a nullable `deleted_at` timestamp — never delete rows from tables containing user-generated content; the GDPR delete flow is implemented as a cascade that sets `deleted_at` and nulls the personal-data columns, then a nightly Inngest job hard-deletes rows older than 30 days.

**Migrations only — no push in prod.** Schema changes go through `drizzle-kit generate` to produce SQL migration files committed to the repo. `drizzle-kit push` is for local development scratch only. Production deploys run `drizzle-kit migrate` as a pre-deploy step. Every migration is reviewed and reversible. This is the discipline that prevents the "I touched the prod schema and now the app is broken" class of incident.

**Repository pattern.** No raw Drizzle queries in route handlers or server actions. Every table has a `lib/db/repositories/<table>.ts` module exporting typed functions like `findSessionById(id, userId)`, `createSession(input)`, `updateSessionStatus(id, status)`. Every read function takes `userId` and filters by it — there is no path in the codebase that returns a row without verifying ownership. This is your defense against cross-tenant data leaks even though "tenant" here is just an individual user.

**Indexes.** Every foreign key gets an index. Every column appearing in a WHERE clause gets an index. Composite indexes for common multi-column queries (e.g., `(user_id, created_at desc)` on sessions). Documented in the schema file with comments explaining why each index exists.

**Transactions.** Any operation that writes to more than one table runs inside a Drizzle transaction. Examples: creating a session also writes the first session turn; completing a session updates the session row and writes the completion event; deleting a user cascades through CVs, sessions, turns, and evaluations atomically.

**Connection management.** Neon's serverless driver handles pooling automatically. The `db` client is a singleton per process, instantiated lazily on first use. No connection-pool tuning needed at this scale.

---

## 📐 Data model

**Why this matters:** The shape of the schema determines what's easy and what's hard for the next year of feature work. The schema below is deliberately structured to make the hardest future feature — replaying past sessions through a new evaluator version — a one-line query rather than a migration.

**`users`** holds the manually-provisioned accounts. Columns: `id`, `username` (unique), `password_hash`, `role` (`user` or `admin`), `created_at`, `updated_at`, `last_login_at`, `deleted_at`.

**`cvs`** stores uploaded CVs with both the raw extracted text and a structured Zod-validated extraction. Columns: `id`, `user_id`, `filename`, `file_hash` (sha256 of upload, used to skip re-parsing identical files), `raw_text`, `structured_json`, `created_at`, `updated_at`, `deleted_at`. The `structured_json` is a JSONB column conforming to a `CvSchema` zod type covering experience timeline, skills, projects, and education.

**`job_descriptions`** stores JDs. Columns: `id`, `user_id`, `source` (`pasted` or `url`), `source_url` (nullable), `raw_text`, `structured_json` (required skills, seniority, stack, responsibilities), `created_at`, `updated_at`, `deleted_at`.

**`question_bank`** holds the curated technical pool. Columns: `id`, `topic` (e.g., `react`, `node`, `sql`, `system_design`), `sub_topic`, `difficulty` (`junior` / `mid` / `senior`), `question_type` (`conceptual` / `scenario` / `debugging` / `design`), `stack_tags` (text array of relevant stacks), `prompt` (the question itself), `model_answer_points` (JSONB array of must-hit points used by the evaluator), `created_at`, `updated_at`, `deleted_at`. Seeded with 150 hand-curated questions before launch.

**`sessions`** is the central session record. Columns: `id`, `user_id`, `cv_id` (nullable), `jd_id` (nullable), `topic_string` (nullable), `target_question_count` (5, 10, 20, or custom 3–30), `follow_up_budget` (computed from target_count), `status` (`in_progress` / `completed` / `abandoned`), `started_at`, `completed_at`, `overall_score` (nullable, populated by evaluator), `report_json` (nullable, populated by evaluator).

**`session_turns`** is the append-only conversation log, one row per question and per answer. Columns: `id`, `session_id`, `sequence` (integer, ordering), `kind` (`core_question` / `follow_up_question` / `user_answer`), `content` (the question text or the user's answer), `question_bank_id` (nullable, set when the question came from the bank), `parent_turn_id` (nullable, set on answers to link back to the question and on follow-ups to link to the answer that triggered them), `evaluation_json` (nullable, populated by evaluator), `created_at`.

**`rubrics`** holds versioned evaluation rubrics. Columns: `id`, `question_type`, `version`, `criteria_json` (the rubric definition), `is_active`, `created_at`. The evaluator reads the active rubric for the question's type at evaluation time — and the rubric version used is recorded on `session_turns.evaluation_json` so old sessions stay reproducible.

**`llm_invocations`** records every LLM call as described in the logging section.

**`events`** records domain events as described in the logging section.

---

## 🛣️ Phased delivery plan

**Why this matters:** Five short phases, each ending at a demoable milestone. The order is chosen so each phase produces something you can actually use, not just "infrastructure complete." Each phase is roughly two to three days of focused solo work — not a sprint, just enough to feel motion without overscoping.

### Phase 0 — Foundation (~2 days)
End state: You can log in as a manually-created user, see a styled empty dashboard, and the logging stack reports every action to Axiom with request-ID-traced traces.

The work: scaffold Next.js with TypeScript strict mode and Tailwind v4. Set up Drizzle, Neon connection, and the initial schema for `users`, `events`, and `llm_invocations`. Wire `iron-session` and `bcryptjs`, build the CLI `pnpm user:create` script, build the login page. Initialize Axiom logging and OpenTelemetry, including the request ID middleware and AsyncLocalStorage context. Set up `instrumentation.ts`. Lay down the design tokens — colors, typography (Bricolage Grotesque feels right given your existing taste), spacing, the small set of shadcn-style primitives over Radix. Build the protected dashboard shell. Acceptance: create a user via CLI, log in, see "Welcome", click logout — every step appears as a structured log line in Axiom with a stitched trace.

### Phase 1 — Topic-only practice path (~3 days)
End state: You can type "Senior React" on the dashboard, run an 8-question session in a chat interface, finish it, and see basic feedback at the end. No CV, no JD, no follow-ups, no Inngest yet — synchronous evaluation at session close.

The work: add `sessions`, `session_turns`, `question_bank`, and `rubrics` tables. Hand-curate and seed 80 starter questions across React, Node, SQL, and behavioral. Build the session setup screen with the Quick/Standard/Deep preset selector. Build the planner — a synchronous Claude call that picks questions from the bank given the topic string and count. Build the chat surface with `useChat`, custom message types for `question` vs `answer`, and Framer Motion message-arrival animations. Build the post-session synchronous evaluation: one Claude call per answer using the question's rubric, aggregated into a simple report page. Acceptance: a full session start-to-finish takes 15 minutes and produces feedback that feels accurate on at least three test runs.

### Phase 2 — CV and JD intelligence (~3 days)
End state: You can upload your real CV and paste a real JD, and the session that runs is visibly tailored to both — questions reference your projects, the topic mix reflects the JD's stack.

The work: add `cvs` and `job_descriptions` tables. Build the CV upload route handling PDF and DOCX through `pdf-parse` and `mammoth`. Build the structured extraction step with Claude returning a Zod-validated JSON object. Build the editable extraction UI so you can correct mistakes. Same flow for JD (paste or URL fetch). Extend the planner to read CV and JD context, compute a topic distribution proportional to the JD's stack emphasis, query the bank with stack-tag filters, and generate behavioral and project-deep-dive questions inline based on the CV's project list. Cache extractions by file hash. Acceptance: upload your CV, paste a Danish-market JD, run a session, and at least two questions reference something specific from your CV.

### Phase 3 — Adaptive follow-ups (~2 days)
End state: After certain answers the AI probes with a sharp follow-up before moving on. Follow-ups are budgeted so sessions don't drag.

The work: build the classifier — a fast Claude Haiku call that scores each answer on correctness, depth, and signal, and returns a verdict of `probe_weakness`, `probe_strength`, or `move_on` plus a generated follow-up question. Implement the session-level budget (computed from target count, capped at 6) and per-question cap of two follow-ups. Wire the classifier into the chat flow between answer submission and the next question. Bias the classifier prompt toward probing strong answers (more enjoyable than relentless drilling on weak ones). Acceptance: run a session where you deliberately give one brilliant answer and one shallow answer — the AI probes both appropriately, and the budget isn't exceeded.

### Phase 4 — Async evaluation pipeline (~3 days)
End state: When a session ends, an Inngest fan-out evaluates every turn against its rubric, runs the JD gap analysis if eligible, and writes a rich report viewable on a polished report page within 60 seconds.

The work: add the Inngest function `session.completed.evaluate`. Step one: fan out per-turn evaluation jobs running Claude with question, answer, rubric, and CV/JD context, returning structured rubric scores with strengths, gaps, and a model-answer paragraph. Step two: aggregate per-topic scores and overall session score. Step three: JD gap analysis — cross-reference JD-extracted requirements against session coverage and scoring, producing a ranked study list. Step four: write the full report to `sessions.report_json` and emit a `session.evaluated` event. Build the report page with tabs for per-answer feedback, topic breakdown, and the gap analysis study list. Add a "report is being prepared" state with polling. Gate the gap analysis on `target_question_count >= 8` and show the upsell-style nudge for shorter sessions. Acceptance: a 10-question session produces a complete report within 90 seconds, and the gap analysis names at least three specific things to study that map back to the JD.

### Phase 5 — Polish and ship (~2 days)
End state: Ready to invite the first three users.

The work: build the session history list on the dashboard with status, score, and date. Build the `/admin` route gated on `role=admin` showing aggregate event counts and LLM cost over time. Build the "delete my account and all data" flow as a cascading soft-delete with the nightly hard-delete Inngest job. Write the one-page privacy notice. Add the data-retention Inngest job (auto-delete CVs and JDs after 90 days of session inactivity). Add error states everywhere — failed uploads, failed extractions, failed evaluations with retry. Run through ten complete sessions to catch the edges. Acceptance: you onboard a friend over coffee, watch them complete a session, and they tell you what they want next.

---

## 🧭 Mental model

This product is three small services in a trench coat: a **CV/JD ingestion service** that turns documents into structured context, a **session orchestrator** that uses that context to pick and adapt questions in real time, and an **async evaluation pipeline** that judges what happened after the fact. The chat surface is just the window the user looks through; the planner is what makes the experience feel personalized; the evaluator is what makes the user come back. Build each as a separable, well-logged, well-typed module — and the gap between hobby project and master prod app collapses to a difference of intent rather than architecture.

Six months from now, the parts of this stack that will still matter are the structured event log, the versioned rubrics table, the LLM cost ledger, and the question bank. Everything else can be replaced incrementally — including the model provider, the UI framework, and the auth layer — without touching the things that make this product interesting. That's the test of a sound architecture, and that's the bar this PRD is built to.
