import { getSession } from "@/lib/auth/session";
import {
  createCv,
  findCvByHash,
} from "@/lib/db/repositories/cvs";
import { recordEvent } from "@/lib/db/repositories/events";
import { extractCv } from "@/lib/extraction/extract";
import { extractRawText, sha256 } from "@/lib/extraction/parse";
import { withApiRoute } from "@/lib/observability/api";
import { logger } from "@/lib/observability/logger";
import { setContextUser } from "@/lib/observability/context";

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export const POST = withApiRoute("api.cv", async (req) => {
  const session = await getSession();
  if (!session.userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  setContextUser(session.userId);
  const log = logger.child("api.cv");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "No file provided." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "File too large (max 8 MB)." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const hash = sha256(buffer);

  // Cache by file hash — skip re-parsing/re-extracting identical uploads.
  const cached = await findCvByHash(session.userId, hash);
  if (cached) {
    log.info("CV cache hit", { cv_id: cached.id });
    return Response.json({ cv: cached });
  }

  let rawText: string;
  try {
    rawText = await extractRawText(buffer, file.name);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Could not read the file." },
      { status: 422 },
    );
  }
  if (rawText.length < 30) {
    return Response.json(
      { error: "Couldn't extract text from that file." },
      { status: 422 },
    );
  }

  const structured = await extractCv(rawText, session.userId);
  const cv = await createCv({
    userId: session.userId,
    filename: file.name,
    fileHash: hash,
    rawText,
    structuredJson: structured,
  });

  await recordEvent("cv_uploaded", {
    userId: session.userId,
    properties: { cv_id: cv.id, filename: file.name },
  });
  log.info("CV uploaded and extracted", { cv_id: cv.id });

  return Response.json({ cv });
});
