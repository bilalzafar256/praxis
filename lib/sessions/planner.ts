import { z } from "zod";

import { generateStructured } from "@/lib/ai/generate";
import { findAllQuestions } from "@/lib/db/repositories/question-bank";
import type { PlannedQuestion } from "@/lib/db/repositories/sessions";
import type { QuestionBankItem } from "@/lib/db/schema";
import type { CvExtraction, JdExtraction } from "@/lib/extraction/schemas";
import { logger } from "@/lib/observability/logger";

const log = logger.child("planner");

const bankSelectionSchema = z.object({ questionIds: z.array(z.string()) });

const generatedSchema = z.object({
  questions: z.array(
    z.object({
      prompt: z.string(),
      questionType: z.enum([
        "conceptual",
        "scenario",
        "debugging",
        "design",
        "behavioral",
      ]),
      topic: z.string(),
      modelAnswerPoints: z.array(z.string()),
    }),
  ),
});

export interface PlanInput {
  userId: string;
  topicString: string;
  targetQuestionCount: number;
  cv?: CvExtraction | null;
  jd?: JdExtraction | null;
}

const SELECT_SYSTEM = `You are an interview planner for a software-engineering practice tool.
Pick the questions that best match the topic and seniority, ordered as a real
interview flows: warm up, build depth, end on the harder material. Prefer variety
in question type and a sensible difficulty curve. Return only ids from the pool.`;

/** Let the model pick `count` bank questions from a candidate pool. */
async function selectFromBank(
  pool: QuestionBankItem[],
  count: number,
  contextPrompt: string,
  userId: string,
): Promise<QuestionBankItem[]> {
  const byId = new Map(pool.map((q) => [q.id, q]));
  const candidates = pool
    .map(
      (q) =>
        `- ${q.id} | topic=${q.topic} | level=${q.difficulty} | type=${q.questionType} | tags=${q.stackTags.join(",")} | ${q.prompt}`,
    )
    .join("\n");

  let selected: string[] = [];
  try {
    const result = await generateStructured({
      purpose: "question_planning",
      schema: bankSelectionSchema,
      system: SELECT_SYSTEM,
      userId,
      prompt: `${contextPrompt}\nNumber to select: ${count}\n\nQuestion pool:\n${candidates}\n\nSelect exactly ${count} question ids, ordered for the interview flow.`,
    });
    selected = result.questionIds.filter((id) => byId.has(id));
  } catch (err) {
    log.warn("Bank selection failed; using fallback", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const ordered: QuestionBankItem[] = [];
  const seen = new Set<string>();
  for (const id of selected) {
    if (!seen.has(id) && byId.has(id)) {
      seen.add(id);
      ordered.push(byId.get(id)!);
    }
  }
  for (const q of pool) {
    if (ordered.length >= count) break;
    if (!seen.has(q.id)) {
      seen.add(q.id);
      ordered.push(q);
    }
  }
  return ordered.slice(0, count);
}

/** Generate CV/JD-specific questions (project deep-dives + behavioral). */
async function generateTailored(
  count: number,
  cv: CvExtraction | null | undefined,
  jd: JdExtraction | null | undefined,
  userId: string,
): Promise<PlannedQuestion[]> {
  if (count <= 0) return [];
  const cvText = cv
    ? `Candidate CV:\nHeadline: ${cv.headline ?? "n/a"}\nSkills: ${cv.skills.join(", ")}\nProjects:\n${cv.projects
        .map((p) => `- ${p.name}: ${p.description} [${p.technologies.join(", ")}]`)
        .join("\n")}\nExperience:\n${cv.experience
        .map((e) => `- ${e.role} @ ${e.company}: ${e.highlights.join("; ")}`)
        .join("\n")}`
    : "No CV provided.";
  const jdText = jd
    ? `Target role:\nTitle: ${jd.title ?? "n/a"} (seniority: ${jd.seniority})\nStack: ${jd.stack.join(", ")}\nResponsibilities: ${jd.responsibilities.join("; ")}`
    : "No JD provided.";

  const result = await generateStructured({
    purpose: "question_generation",
    schema: generatedSchema,
    userId,
    system:
      "You generate interview questions tailored to one candidate. Reference specific projects, technologies, and experience from the CV by name. Mix project deep-dives with role-relevant scenarios, and include exactly one behavioral question. Each question needs must-hit model_answer_points for grading.",
    prompt: `${cvText}\n\n${jdText}\n\nGenerate exactly ${count} questions tailored to this candidate and role. At least ${Math.max(1, count - 1)} must reference something specific from the CV (a named project, technology, or role). Put the behavioral question last.`,
  });

  return result.questions.slice(0, count).map((q) => ({
    prompt: q.prompt,
    questionBankId: null,
    metadata: {
      topic: q.topic,
      questionType: q.questionType,
      modelAnswerPoints: q.modelAnswerPoints,
    },
  }));
}

/** Filter the bank toward the JD's stack emphasis (falls back to full pool). */
function filterByStack(
  pool: QuestionBankItem[],
  jd: JdExtraction | null | undefined,
): QuestionBankItem[] {
  if (!jd || jd.stack.length === 0) return pool;
  const stack = jd.stack.map((s) => s.toLowerCase());
  const matches = pool.filter((q) => {
    const hay = [q.topic, ...q.stackTags].map((s) => s.toLowerCase());
    return hay.some((h) => stack.some((s) => h.includes(s) || s.includes(h)));
  });
  // Keep behavioral questions available regardless of stack.
  const behavioral = pool.filter((q) => q.questionType === "behavioral");
  const merged = [...new Set([...matches, ...behavioral])];
  return merged.length >= 4 ? merged : pool;
}

/**
 * Planner. Without CV/JD it selects bank questions for the topic string (Phase
 * 1). With CV/JD it tailors: bank questions filtered to the JD stack plus
 * LLM-generated questions that reference the candidate's actual CV (Phase 2).
 */
export async function planSession(input: PlanInput): Promise<PlannedQuestion[]> {
  const pool = await findAllQuestions();
  if (pool.length === 0) {
    throw new Error("Question bank is empty — run `pnpm db:seed`.");
  }
  const count = Math.min(input.targetQuestionCount, 30);
  const tailored = Boolean(input.cv || input.jd);

  if (!tailored) {
    const picked = await selectFromBank(
      pool,
      Math.min(count, pool.length),
      `Requested topic: "${input.topicString}"`,
      input.userId,
    );
    return picked.map((q) => ({ prompt: q.prompt, questionBankId: q.id }));
  }

  // Tailored: ~30% generated CV/JD questions (at least 2 when a CV is present).
  const generatedCount = input.cv
    ? Math.min(Math.max(2, Math.round(count * 0.3)), count - 1)
    : 0;
  const bankCount = count - generatedCount;

  const filtered = filterByStack(pool, input.jd);
  const jdContext = input.jd
    ? `Target role stack (most important first): ${input.jd.stack.join(", ")}. Seniority: ${input.jd.seniority}. Cover the stack proportional to its emphasis.`
    : `Requested topic: "${input.topicString}"`;

  const [bankQuestions, generated] = await Promise.all([
    selectFromBank(
      filtered,
      Math.min(bankCount, filtered.length),
      jdContext,
      input.userId,
    ),
    generateTailored(generatedCount, input.cv, input.jd, input.userId),
  ]);

  const bankPlanned: PlannedQuestion[] = bankQuestions.map((q) => ({
    prompt: q.prompt,
    questionBankId: q.id,
  }));

  // Interleave: technical bank first, CV-specific deep-dives next, behavioral last.
  const behavioralGenerated = generated.filter(
    (g) => g.metadata?.questionType === "behavioral",
  );
  const otherGenerated = generated.filter(
    (g) => g.metadata?.questionType !== "behavioral",
  );

  return [...bankPlanned, ...otherGenerated, ...behavioralGenerated].slice(
    0,
    count,
  );
}
