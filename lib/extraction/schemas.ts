import { z } from "zod";

/**
 * Zod schemas for structured CV and JD extraction (PRD data model). Stored on
 * cvs.structured_json and job_descriptions.structured_json, and validated at the
 * LLM boundary via generateObject.
 */

export const cvSchema = z.object({
  name: z.string().nullable(),
  headline: z.string().nullable(),
  yearsExperience: z.number().nullable(),
  skills: z.array(z.string()),
  experience: z.array(
    z.object({
      company: z.string(),
      role: z.string(),
      period: z.string().nullable(),
      highlights: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      technologies: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string().nullable(),
      year: z.string().nullable(),
    }),
  ),
});

export type CvExtraction = z.infer<typeof cvSchema>;

export const jdSchema = z.object({
  title: z.string().nullable(),
  seniority: z.enum(["junior", "mid", "senior", "unknown"]),
  stack: z.array(z.string()), // technologies emphasised, most important first
  requiredSkills: z.array(z.string()),
  responsibilities: z.array(z.string()),
  niceToHave: z.array(z.string()),
});

export type JdExtraction = z.infer<typeof jdSchema>;
