import { and, desc, eq, isNull } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { jobDescriptions, type JobDescription } from "@/lib/db/schema";
import type { JdExtraction } from "@/lib/extraction/schemas";

export async function findJdById(
  id: string,
  userId: string,
): Promise<JobDescription | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(jobDescriptions)
    .where(
      and(
        eq(jobDescriptions.id, id),
        eq(jobDescriptions.userId, userId),
        isNull(jobDescriptions.deletedAt),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function createJd(input: {
  userId: string;
  source: "pasted" | "url";
  sourceUrl?: string | null;
  rawText: string;
  structuredJson: JdExtraction;
}): Promise<JobDescription> {
  const db = getDb();
  const [row] = await db
    .insert(jobDescriptions)
    .values({
      userId: input.userId,
      source: input.source,
      sourceUrl: input.sourceUrl ?? null,
      rawText: input.rawText,
      structuredJson: input.structuredJson,
    })
    .returning();
  if (!row) throw new Error("Failed to save job description.");
  return row;
}

export async function updateJdStructured(
  id: string,
  userId: string,
  structuredJson: JdExtraction,
): Promise<void> {
  const db = getDb();
  await db
    .update(jobDescriptions)
    .set({ structuredJson })
    .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, userId)));
}

export async function listJds(userId: string): Promise<JobDescription[]> {
  const db = getDb();
  return db
    .select()
    .from(jobDescriptions)
    .where(
      and(eq(jobDescriptions.userId, userId), isNull(jobDescriptions.deletedAt)),
    )
    .orderBy(desc(jobDescriptions.createdAt));
}
