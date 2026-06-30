"use server";

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { findCvById, updateCvStructured } from "@/lib/db/repositories/cvs";
import {
  findJdById,
  updateJdStructured,
} from "@/lib/db/repositories/job-descriptions";
import type { CvExtraction, JdExtraction } from "@/lib/extraction/schemas";

async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session.userId) redirect("/login");
  return session.userId;
}

/** Persist user corrections to the CV's editable fields (skills). */
export async function saveCvSkills(
  cvId: string,
  skills: string[],
): Promise<{ error: string } | undefined> {
  const userId = await requireUserId();
  const cv = await findCvById(cvId, userId);
  if (!cv || !cv.structuredJson) return { error: "CV not found." };
  const structured = cv.structuredJson as CvExtraction;
  await updateCvStructured(cvId, userId, {
    ...structured,
    skills: skills.filter(Boolean),
  });
  return undefined;
}

/** Persist user corrections to the JD's editable fields. */
export async function saveJdFields(
  jdId: string,
  fields: {
    stack: string[];
    requiredSkills: string[];
    seniority: JdExtraction["seniority"];
  },
): Promise<{ error: string } | undefined> {
  const userId = await requireUserId();
  const jd = await findJdById(jdId, userId);
  if (!jd || !jd.structuredJson) return { error: "Job description not found." };
  const structured = jd.structuredJson as JdExtraction;
  await updateJdStructured(jdId, userId, {
    ...structured,
    stack: fields.stack.filter(Boolean),
    requiredSkills: fields.requiredSkills.filter(Boolean),
    seniority: fields.seniority,
  });
  return undefined;
}
