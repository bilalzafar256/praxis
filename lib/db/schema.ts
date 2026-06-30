import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Conventions (see PRD "Database architecture"):
 *  - UUID primary keys generated server-side.
 *  - Every table has created_at / updated_at, maintained by Drizzle.
 *  - Soft deletes via a nullable deleted_at; never hard-delete user content inline.
 *  - Every FK and every WHERE-clause column is indexed (with a reason comment).
 *  - `casing: "snake_case"` in drizzle.config maps these camelCase keys to
 *    snake_case columns, so the TS surface stays idiomatic.
 */

export const userRole = pgEnum("user_role", ["user", "admin"]);

/** Reusable audit timestamps. */
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// users — manually provisioned accounts (no public signup).
// ---------------------------------------------------------------------------
export const users = pgTable(
  "users",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull().default("user"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    // Username is the login key; unique among non-deleted rows is enforced in
    // the repository, while this index guarantees fast lookups + global unique.
    uniqueIndex("users_username_unique").on(t.username),
  ],
);

// ---------------------------------------------------------------------------
// events — lightweight product/domain event log, queried with SQL from /admin.
// ---------------------------------------------------------------------------
export const events = pgTable(
  "events",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Nullable: some events (e.g. system jobs) have no user.
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    eventName: text("event_name").notNull(),
    properties: jsonb("properties").notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("events_user_id_idx").on(t.userId), // FK index
    index("events_event_name_idx").on(t.eventName), // filter by event type
    index("events_created_at_idx").on(t.createdAt), // time-series queries
  ],
);

// ---------------------------------------------------------------------------
// llm_invocations — per-call LLM cost/latency ledger. Written in Phase 1+.
// ---------------------------------------------------------------------------
export const llmInvocations = pgTable(
  "llm_invocations",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    // No FK yet — the sessions table arrives in Phase 1.
    sessionId: uuid("session_id"),
    purpose: text("purpose").notNull(), // question_generation | answer_classification | …
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    latencyMs: integer("latency_ms").notNull().default(0),
    promptTemplateId: text("prompt_template_id"),
    success: boolean("success").notNull().default(true),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("llm_invocations_user_id_idx").on(t.userId), // FK index
    index("llm_invocations_session_id_idx").on(t.sessionId), // per-session cost
    index("llm_invocations_purpose_idx").on(t.purpose), // cost by purpose
    index("llm_invocations_created_at_idx").on(t.createdAt), // time-series
  ],
);

// ---------------------------------------------------------------------------
// Phase 1 — practice sessions
// ---------------------------------------------------------------------------

export const difficulty = pgEnum("difficulty", ["junior", "mid", "senior"]);
export const questionType = pgEnum("question_type", [
  "conceptual",
  "scenario",
  "debugging",
  "design",
  "behavioral",
]);
export const sessionStatus = pgEnum("session_status", [
  "in_progress",
  "evaluating",
  "completed",
  "abandoned",
]);
export const turnKind = pgEnum("turn_kind", [
  "core_question",
  "follow_up_question",
  "user_answer",
]);

// question_bank — curated technical pool, seeded before launch.
export const questionBank = pgTable(
  "question_bank",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    topic: text("topic").notNull(), // react | node | sql | behavioral | …
    subTopic: text("sub_topic"),
    difficulty: difficulty("difficulty").notNull(),
    questionType: questionType("question_type").notNull(),
    stackTags: text("stack_tags").array().notNull().default(sql`'{}'`),
    prompt: text("prompt").notNull(),
    // Must-hit points the evaluator scores against.
    modelAnswerPoints: jsonb("model_answer_points").notNull().default(sql`'[]'::jsonb`),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("question_bank_topic_idx").on(t.topic), // planner filters by topic
    index("question_bank_difficulty_idx").on(t.difficulty),
    index("question_bank_type_idx").on(t.questionType), // join to rubric
  ],
);

// rubrics — versioned evaluation rubrics, one active per question_type.
export const rubrics = pgTable(
  "rubrics",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    questionType: questionType("question_type").notNull(),
    version: integer("version").notNull().default(1),
    criteria: jsonb("criteria").notNull(), // RubricCriteria[]
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("rubrics_type_active_idx").on(t.questionType, t.isActive), // active lookup
  ],
);

// sessions — the central session record.
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cvId: uuid("cv_id").references(() => cvs.id, { onDelete: "set null" }),
    jdId: uuid("jd_id").references(() => jobDescriptions.id, {
      onDelete: "set null",
    }),
    topicString: text("topic_string"),
    targetQuestionCount: integer("target_question_count").notNull(),
    followUpBudget: integer("follow_up_budget").notNull().default(0),
    status: sessionStatus("status").notNull().default("in_progress"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    overallScore: numeric("overall_score", { precision: 5, scale: 2 }),
    reportJson: jsonb("report_json"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("sessions_user_id_created_at_idx").on(t.userId, t.createdAt.desc()), // dashboard list
    index("sessions_status_idx").on(t.status),
  ],
);

// session_turns — append-only conversation log (one row per question/answer).
export const sessionTurns = pgTable(
  "session_turns",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    kind: turnKind("kind").notNull(),
    content: text("content").notNull(),
    questionBankId: uuid("question_bank_id").references(() => questionBank.id, {
      onDelete: "set null",
    }),
    parentTurnId: uuid("parent_turn_id"), // self-ref (answer→question, follow-up→answer)
    // For generated (non-bank) questions: { topic, questionType, modelAnswerPoints }.
    metadata: jsonb("metadata"),
    evaluationJson: jsonb("evaluation_json"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("session_turns_session_id_sequence_idx").on(t.sessionId, t.sequence), // replay order
    index("session_turns_question_bank_id_idx").on(t.questionBankId),
  ],
);

// ---------------------------------------------------------------------------
// Phase 2 — CV and JD intelligence
// ---------------------------------------------------------------------------

export const jdSource = pgEnum("jd_source", ["pasted", "url"]);

// cvs — uploaded CVs with raw text + structured extraction (cached by file hash).
export const cvs = pgTable(
  "cvs",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    fileHash: text("file_hash").notNull(), // sha256 of upload — skip re-parsing
    rawText: text("raw_text").notNull(),
    structuredJson: jsonb("structured_json"), // CvSchema
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("cvs_user_id_idx").on(t.userId),
    index("cvs_user_id_hash_idx").on(t.userId, t.fileHash), // cache lookup
  ],
);

// job_descriptions — pasted or URL-fetched JDs with structured extraction.
export const jobDescriptions = pgTable(
  "job_descriptions",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: jdSource("source").notNull(),
    sourceUrl: text("source_url"),
    rawText: text("raw_text").notNull(),
    structuredJson: jsonb("structured_json"), // JdSchema
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("job_descriptions_user_id_idx").on(t.userId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Cv = typeof cvs.$inferSelect;
export type JobDescription = typeof jobDescriptions.$inferSelect;
export type Event = typeof events.$inferSelect;
export type LlmInvocation = typeof llmInvocations.$inferSelect;
export type QuestionBankItem = typeof questionBank.$inferSelect;
export type NewQuestionBankItem = typeof questionBank.$inferInsert;
export type Rubric = typeof rubrics.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
export type SessionTurn = typeof sessionTurns.$inferSelect;
export type NewSessionTurn = typeof sessionTurns.$inferInsert;
