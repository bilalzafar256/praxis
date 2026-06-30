import { and, eq, inArray, isNull } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { questionBank, type QuestionBankItem } from "@/lib/db/schema";

/** All non-deleted questions for a topic (planner input). */
export async function findQuestionsByTopic(
  topic: string,
): Promise<QuestionBankItem[]> {
  const db = getDb();
  return db
    .select()
    .from(questionBank)
    .where(and(eq(questionBank.topic, topic), isNull(questionBank.deletedAt)));
}

/** Every non-deleted question (planner fallback when topic is broad). */
export async function findAllQuestions(): Promise<QuestionBankItem[]> {
  const db = getDb();
  return db.select().from(questionBank).where(isNull(questionBank.deletedAt));
}

export async function findQuestionsByIds(
  ids: string[],
): Promise<QuestionBankItem[]> {
  if (ids.length === 0) return [];
  const db = getDb();
  return db
    .select()
    .from(questionBank)
    .where(and(inArray(questionBank.id, ids), isNull(questionBank.deletedAt)));
}
