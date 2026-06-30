/**
 * Seed the rubrics and the starter question bank.
 *
 *   pnpm db:seed
 *
 * Idempotent: clears both tables then re-inserts. Questions span React, Node,
 * SQL, and behavioral — enough variety for Quick/Standard/Deep sessions.
 */
import { config } from "dotenv";

config({ path: ".env.local" });

import { getDb } from "@/lib/db";
import {
  questionBank,
  rubrics,
  type NewQuestionBankItem,
} from "@/lib/db/schema";

type RubricSeed = {
  questionType: NewQuestionBankItem["questionType"];
  criteria: { key: string; label: string; description: string; weight: number }[];
};

const RUBRICS: RubricSeed[] = [
  {
    questionType: "conceptual",
    criteria: [
      { key: "correctness", label: "Correctness", description: "Are the technical claims accurate?", weight: 0.5 },
      { key: "depth", label: "Depth", description: "Does the answer go beyond surface level, covering why and when?", weight: 0.3 },
      { key: "clarity", label: "Clarity", description: "Is the explanation well-structured and easy to follow?", weight: 0.2 },
    ],
  },
  {
    questionType: "scenario",
    criteria: [
      { key: "correctness", label: "Correctness", description: "Is the proposed approach technically sound?", weight: 0.4 },
      { key: "tradeoffs", label: "Trade-off analysis", description: "Does it weigh alternatives and their costs?", weight: 0.35 },
      { key: "practicality", label: "Practicality", description: "Would this work in a real production setting?", weight: 0.25 },
    ],
  },
  {
    questionType: "debugging",
    criteria: [
      { key: "diagnosis", label: "Diagnosis", description: "Does it correctly identify the root cause?", weight: 0.45 },
      { key: "solution", label: "Solution", description: "Is the fix correct and complete?", weight: 0.35 },
      { key: "communication", label: "Communication", description: "Is the reasoning explained clearly?", weight: 0.2 },
    ],
  },
  {
    questionType: "design",
    criteria: [
      { key: "requirements", label: "Requirements", description: "Does it clarify and scope the problem?", weight: 0.2 },
      { key: "architecture", label: "Architecture", description: "Is the component/data design coherent?", weight: 0.35 },
      { key: "tradeoffs", label: "Trade-offs", description: "Does it justify choices against alternatives?", weight: 0.25 },
      { key: "scalability", label: "Scalability", description: "Does it consider failure modes and growth?", weight: 0.2 },
    ],
  },
  {
    questionType: "behavioral",
    criteria: [
      { key: "structure", label: "Structure (STAR)", description: "Situation, Task, Action, Result clearly laid out?", weight: 0.35 },
      { key: "specificity", label: "Specificity", description: "Concrete details and the candidate's own contribution?", weight: 0.4 },
      { key: "reflection", label: "Reflection", description: "Insight into what was learned or would change?", weight: 0.25 },
    ],
  },
];

const Q = (
  topic: string,
  subTopic: string,
  difficulty: NewQuestionBankItem["difficulty"],
  questionType: NewQuestionBankItem["questionType"],
  stackTags: string[],
  prompt: string,
  modelAnswerPoints: string[],
): NewQuestionBankItem => ({
  topic,
  subTopic,
  difficulty,
  questionType,
  stackTags,
  prompt,
  modelAnswerPoints,
});

const QUESTIONS: NewQuestionBankItem[] = [
  // ---- React ----
  Q("react", "hooks", "mid", "conceptual", ["react"],
    "Explain the rules of hooks. Why can't you call hooks inside loops or conditions?",
    ["Hooks must be called at the top level, in the same order every render", "React tracks hook state by call index, not by name", "Conditional calls break the index-to-state mapping", "Applies to custom hooks too"]),
  Q("react", "useEffect", "mid", "conceptual", ["react"],
    "What does the dependency array of useEffect control, and what are the consequences of getting it wrong?",
    ["Determines when the effect re-runs", "Empty array = run once on mount", "Missing deps cause stale closures", "Over-broad deps cause excess runs / loops", "Cleanup function runs before re-run and on unmount"]),
  Q("react", "performance", "senior", "scenario", ["react"],
    "A list of 5,000 rows re-renders sluggishly on every keystroke in a search box. Walk through how you'd diagnose and fix it.",
    ["Profile with React DevTools to find what re-renders", "Debounce the input / decouple input state", "Virtualize the list (windowing)", "Memoize rows with React.memo and stable props", "useMemo for derived filtered data", "Avoid inline object/function props"]),
  Q("react", "state", "mid", "conceptual", ["react"],
    "When would you lift state up versus reach for a context or external store? What are the trade-offs?",
    ["Lift state when few components share it", "Context for cross-cutting, low-frequency values", "Context re-renders all consumers on change", "External store (Zustand/Redux) for high-frequency or large state", "Avoid premature global state"]),
  Q("react", "reconciliation", "senior", "conceptual", ["react"],
    "How does React's reconciliation use keys, and what bug appears when you use array index as a key on a reorderable list?",
    ["Keys identify elements across renders", "Index keys break when items reorder/insert/delete", "State/DOM gets associated with the wrong item", "Use stable unique ids"]),
  Q("react", "data-fetching", "mid", "scenario", ["react"],
    "You need to fetch data when a component mounts and handle loading, error, and race conditions if the id prop changes quickly. How do you implement this correctly?",
    ["useEffect keyed on id", "Track loading and error states", "Cancel/ignore stale responses (AbortController or ignore flag)", "Cleanup on unmount", "Consider a data library (React Query/SWR)"]),
  Q("react", "forms", "junior", "conceptual", ["react"],
    "What is the difference between a controlled and an uncontrolled component in React?",
    ["Controlled: value driven by state via props", "Uncontrolled: DOM holds the value, read via ref", "Controlled enables validation/derived UI", "defaultValue for uncontrolled"]),
  Q("react", "context", "mid", "debugging", ["react"],
    "A context provider's value is an inline object. Consumers re-render constantly even when their data didn't change. Why, and how do you fix it?",
    ["Inline object is a new reference every render", "All consumers re-render on reference change", "Memoize the value with useMemo", "Split contexts by update frequency"]),
  Q("react", "suspense", "senior", "conceptual", ["react"],
    "Explain what React Suspense does and how it changes the way you think about loading states.",
    ["Suspense lets components 'wait' for async resources", "Declarative fallback UI instead of manual loading flags", "Works with lazy and data frameworks", "Enables streaming SSR", "Boundaries control granularity"]),
  Q("react", "hooks", "senior", "scenario", ["react"],
    "Describe how you'd build a reusable useDebouncedValue hook. What edge cases matter?",
    ["useState for debounced value + useEffect with timeout", "Clear timeout on change/unmount", "Configurable delay", "Handle rapid changes", "Type-safe generic"]),
  Q("react", "rendering", "mid", "debugging", ["react"],
    "A component calls setState inside render and the app crashes with 'too many re-renders'. What's happening and how do you fix it?",
    ["setState during render triggers another render → infinite loop", "Move it into an event handler or effect", "Or derive the value during render instead of storing it"]),
  Q("react", "accessibility", "junior", "conceptual", ["react"],
    "What are a few things you do to keep a React UI accessible?",
    ["Semantic HTML elements", "Labels tied to inputs", "Keyboard navigation / focus management", "ARIA only when needed", "Color contrast"]),

  // ---- Node ----
  Q("node", "event-loop", "mid", "conceptual", ["node"],
    "Explain the Node.js event loop. How do microtasks (promises) relate to macrotasks (timers, I/O)?",
    ["Single-threaded loop with phases", "Microtask queue drains after each task/phase", "Promises/process.nextTick are microtasks", "setTimeout/setImmediate are macrotasks", "Blocking the loop blocks everything"]),
  Q("node", "async", "mid", "debugging", ["node"],
    "An async function swallows errors silently in production. Walk through the likely causes and how you'd ensure errors surface.",
    ["Unawaited promise / missing await", "Missing try/catch around await", "Unhandled rejection handler", "Errors in event emitters not caught", "Propagate and log with context"]),
  Q("node", "streams", "senior", "scenario", ["node"],
    "You must process a 10GB CSV without exhausting memory. How do you approach it in Node?",
    ["Use streams, not readFile", "Pipe through a CSV parser transform", "Backpressure via pipe/pipeline", "Handle errors on every stream", "Batch DB writes"]),
  Q("node", "express", "mid", "conceptual", ["node", "express"],
    "How does Express middleware work, and what's the significance of the (err, req, res, next) signature?",
    ["Middleware runs in order, calls next()", "Four-arg signature marks error-handling middleware", "Errors passed via next(err)", "Order matters", "Terminating vs non-terminating"]),
  Q("node", "security", "senior", "scenario", ["node"],
    "Name the top things you'd do to harden a public Node/Express API.",
    ["Input validation at boundaries", "Rate limiting", "Helmet/security headers", "Parameterized queries (no injection)", "AuthN/AuthZ on every route", "Secrets in env, not code", "Dependency auditing"]),
  Q("node", "modules", "junior", "conceptual", ["node"],
    "What's the difference between CommonJS and ES modules in Node, and why does it sometimes cause friction?",
    ["require vs import/export", "CJS synchronous, ESM asynchronous + static", "interop quirks (default exports)", "package.json type field", "__dirname not in ESM"]),
  Q("node", "performance", "senior", "debugging", ["node"],
    "A Node service has rising p99 latency under load while CPU sits near 100% on one core. What's your hypothesis and how do you confirm it?",
    ["Event loop blocked by sync CPU work", "Profile with --prof / clinic", "Offload to worker threads or a queue", "Check event-loop lag metric", "Cluster/scale horizontally"]),
  Q("node", "error-handling", "mid", "conceptual", ["node"],
    "How should you handle uncaughtException and unhandledRejection in a production Node process?",
    ["Log with full context", "Treat as fatal — process is in unknown state", "Graceful shutdown then exit", "Let process manager restart", "Don't resume normal operation"]),
  Q("node", "auth", "mid", "scenario", ["node"],
    "Compare session cookies and JWTs for authenticating a web API. When would you pick each?",
    ["Sessions: server state, easy revocation", "JWT: stateless, scales, harder to revoke", "Cookie security flags (httpOnly, secure, sameSite)", "Token expiry/refresh", "Storage/XSS considerations"]),
  Q("node", "testing", "junior", "conceptual", ["node"],
    "What's the difference between unit, integration, and end-to-end tests, and how do you decide the mix?",
    ["Unit: isolated logic, fast", "Integration: modules together / real DB", "E2E: full system through the UI/API", "Test pyramid: many unit, fewer E2E", "Trade speed vs confidence"]),

  // ---- SQL ----
  Q("sql", "joins", "mid", "conceptual", ["sql"],
    "Explain the difference between INNER, LEFT, and FULL OUTER JOIN with an example of when each matters.",
    ["INNER: only matching rows", "LEFT: all left + matched right (nulls otherwise)", "FULL: all rows from both sides", "Use LEFT to find missing relationships", "NULL handling"]),
  Q("sql", "indexing", "senior", "scenario", ["sql"],
    "A query filtering on user_id and ordering by created_at is slow on a large table. How do you make it fast?",
    ["Composite index on (user_id, created_at)", "Order matters for range + sort", "EXPLAIN/EXPLAIN ANALYZE to verify index use", "Covering index to avoid heap lookups", "Watch write-cost trade-off"]),
  Q("sql", "transactions", "mid", "conceptual", ["sql"],
    "What do the ACID properties guarantee, and what problems do isolation levels address?",
    ["Atomicity, Consistency, Isolation, Durability", "Isolation prevents dirty/non-repeatable/phantom reads", "Levels trade consistency for concurrency", "Read committed vs serializable", "Locking/MVCC"]),
  Q("sql", "n+1", "mid", "debugging", ["sql"],
    "An ORM-backed endpoint fires hundreds of queries to render one page. Diagnose and fix it.",
    ["Classic N+1 query problem", "Lazy loading per row", "Fix with a join / eager load / IN query", "Batch/dataloader pattern", "Verify query count"]),
  Q("sql", "aggregation", "mid", "conceptual", ["sql"],
    "Explain GROUP BY and the difference between WHERE and HAVING.",
    ["GROUP BY collapses rows into groups", "WHERE filters rows before grouping", "HAVING filters groups after aggregation", "Aggregate functions (COUNT, SUM)", "Columns must be grouped or aggregated"]),
  Q("sql", "normalization", "senior", "scenario", ["sql"],
    "When would you denormalize a schema, and what do you give up?",
    ["Denormalize for read performance", "Trade integrity/duplication for speed", "Risk of update anomalies", "Use when reads dominate / joins too costly", "Keep source of truth"]),
  Q("sql", "window-functions", "senior", "conceptual", ["sql"],
    "What problems do window functions solve that GROUP BY can't, and give an example.",
    ["Compute aggregates without collapsing rows", "ROW_NUMBER/RANK/running totals", "PARTITION BY + ORDER BY", "Example: top-N per group / running sum", "Keep row detail"]),
  Q("sql", "concurrency", "senior", "debugging", ["sql"],
    "Two requests increment the same counter row and one update is lost. Explain why and how to prevent it.",
    ["Read-modify-write race / lost update", "Use atomic UPDATE ... SET x = x + 1", "Or SELECT FOR UPDATE / optimistic locking", "Transaction isolation", "Avoid app-side read-then-write"]),

  // ---- Behavioral ----
  Q("behavioral", "conflict", "mid", "behavioral", ["behavioral"],
    "Tell me about a time you disagreed with a teammate on a technical decision. How did you handle it?",
    ["Concrete situation and stakes", "Listened to the other view", "Used data/prototypes to decide", "Outcome and what was shipped", "Relationship preserved"]),
  Q("behavioral", "failure", "mid", "behavioral", ["behavioral"],
    "Describe a project or feature that didn't go as planned. What happened and what did you learn?",
    ["Honest, specific failure", "Own contribution (not blame)", "Concrete impact", "What changed afterward", "Reflection/learning"]),
  Q("behavioral", "ownership", "senior", "behavioral", ["behavioral"],
    "Tell me about a time you took ownership of something outside your direct responsibilities.",
    ["Identified a gap proactively", "Took initiative", "Coordinated with others", "Measurable outcome", "Sustained the improvement"]),
  Q("behavioral", "prioritization", "mid", "behavioral", ["behavioral"],
    "Describe a time you had too much to do and not enough time. How did you decide what to work on?",
    ["Clear competing demands", "Framework for prioritizing (impact/urgency)", "Communicated trade-offs to stakeholders", "Result", "What you'd do differently"]),
  Q("behavioral", "learning", "junior", "behavioral", ["behavioral"],
    "Tell me about a time you had to learn a new technology quickly to ship something.",
    ["Specific tech and deadline", "Approach to learning", "How you de-risked", "Delivered outcome", "Retained knowledge"]),
  Q("behavioral", "feedback", "mid", "behavioral", ["behavioral"],
    "Describe a time you received difficult feedback. How did you respond?",
    ["Specific feedback received", "Initial reaction handled maturely", "Concrete change made", "Improved result", "Growth mindset"]),
  Q("behavioral", "impact", "senior", "behavioral", ["behavioral"],
    "Tell me about the project you're most proud of and why it mattered.",
    ["Clear context and your role", "Technical and business impact", "Challenges overcome", "Quantified result where possible", "Why it mattered to users/team"]),
  Q("behavioral", "collaboration", "junior", "behavioral", ["behavioral"],
    "Describe how you worked with a designer or product manager to ship a feature.",
    ["Cross-functional context", "Communication approach", "Handled ambiguity/changes", "Shipped outcome", "What made it work"]),
];

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local first.");
  }
  const db = getDb();

  await db.delete(rubrics);
  await db.delete(questionBank);

  await db.insert(rubrics).values(
    RUBRICS.map((r) => ({
      questionType: r.questionType,
      version: 1,
      criteria: r.criteria,
      isActive: true,
    })),
  );

  await db.insert(questionBank).values(QUESTIONS);

  const byTopic = QUESTIONS.reduce<Record<string, number>>((acc, q) => {
    acc[q.topic] = (acc[q.topic] ?? 0) + 1;
    return acc;
  }, {});

  console.log(`\n✓ Seeded ${RUBRICS.length} rubrics and ${QUESTIONS.length} questions`);
  console.log(`  by topic: ${JSON.stringify(byTopic)}`);
}

main().catch((err) => {
  console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
