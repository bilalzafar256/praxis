import { and, desc, eq, isNull } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { cvs, type Cv } from "@/lib/db/schema";
import type { CvExtraction } from "@/lib/extraction/schemas";

/** Cache hit: same user re-uploading an identical file (sha256 match). */
export async function findCvByHash(
  userId: string,
  fileHash: string,
): Promise<Cv | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(cvs)
    .where(
      and(
        eq(cvs.userId, userId),
        eq(cvs.fileHash, fileHash),
        isNull(cvs.deletedAt),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function findCvById(
  id: string,
  userId: string,
): Promise<Cv | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(cvs)
    .where(and(eq(cvs.id, id), eq(cvs.userId, userId), isNull(cvs.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function createCv(input: {
  userId: string;
  filename: string;
  fileHash: string;
  rawText: string;
  structuredJson: CvExtraction;
}): Promise<Cv> {
  const db = getDb();
  const [row] = await db.insert(cvs).values(input).returning();
  if (!row) throw new Error("Failed to save CV.");
  return row;
}

export async function updateCvStructured(
  id: string,
  userId: string,
  structuredJson: CvExtraction,
): Promise<void> {
  const db = getDb();
  await db
    .update(cvs)
    .set({ structuredJson })
    .where(and(eq(cvs.id, id), eq(cvs.userId, userId)));
}

export async function listCvs(userId: string): Promise<Cv[]> {
  const db = getDb();
  return db
    .select()
    .from(cvs)
    .where(and(eq(cvs.userId, userId), isNull(cvs.deletedAt)))
    .orderBy(desc(cvs.createdAt));
}
