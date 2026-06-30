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

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Event = typeof events.$inferSelect;
export type LlmInvocation = typeof llmInvocations.$inferSelect;
