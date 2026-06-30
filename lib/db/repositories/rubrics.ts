import { and, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { rubrics, type Rubric } from "@/lib/db/schema";

/** The active rubric for a question type, recorded on the turn for reproducibility. */
export async function findActiveRubric(
  questionType: Rubric["questionType"],
): Promise<Rubric | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(rubrics)
    .where(
      and(
        eq(rubrics.questionType, questionType),
        eq(rubrics.isActive, true),
      ),
    )
    .limit(1);
  return rows[0];
}
