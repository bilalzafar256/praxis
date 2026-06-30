import { generateStructured } from "@/lib/ai/generate";

import { cvSchema, jdSchema, type CvExtraction, type JdExtraction } from "./schemas";

/** Claude turns raw CV text into a validated structured object. */
export function extractCv(
  rawText: string,
  userId: string,
): Promise<CvExtraction> {
  return generateStructured({
    purpose: "cv_extraction",
    schema: cvSchema,
    userId,
    system:
      "Extract a software engineer's CV into structured data. Be faithful to the source; do not invent experience, projects, or skills. Use null where information is absent.",
    prompt: `CV text:\n\n${rawText}`,
  });
}

/** Claude turns raw JD text into a validated structured object. */
export function extractJd(
  rawText: string,
  userId: string,
): Promise<JdExtraction> {
  return generateStructured({
    purpose: "jd_extraction",
    schema: jdSchema,
    userId,
    system:
      "Extract a job description into structured data for an interview-prep tool. Order `stack` by emphasis (most important technologies first). Infer seniority from the text; use 'unknown' if unclear.",
    prompt: `Job description text:\n\n${rawText}`,
  });
}
