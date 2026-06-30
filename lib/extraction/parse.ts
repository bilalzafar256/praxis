import { createHash } from "node:crypto";

import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

/**
 * Extract raw text from an uploaded CV. PDF via pdf-parse, DOCX via mammoth —
 * both run in the Node.js serverless runtime and cover ~95% of real CVs (PRD).
 */
export async function extractRawText(
  buffer: Buffer,
  filename: string,
): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    const result = await parser.getText();
    return result.text.trim();
  }
  if (lower.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return buffer.toString("utf8").trim();
  }
  throw new Error("Unsupported file type. Upload a PDF, DOCX, or TXT.");
}

export function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}
