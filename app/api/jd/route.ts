import { z } from "zod";

import { getSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/repositories/events";
import { createJd } from "@/lib/db/repositories/job-descriptions";
import { extractJd } from "@/lib/extraction/extract";
import { withApiRoute } from "@/lib/observability/api";
import { setContextUser } from "@/lib/observability/context";
import { logger } from "@/lib/observability/logger";

const bodySchema = z.union([
  z.object({ rawText: z.string().trim().min(40).max(40000) }),
  z.object({ url: z.string().url() }),
]);

/** Best-effort HTML → text for URL-fetched JDs. */
function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const POST = withApiRoute("api.jd", async (req) => {
  const session = await getSession();
  if (!session.userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  setContextUser(session.userId);
  const log = logger.child("api.jd");

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "Paste the job description text or provide a valid URL." },
      { status: 400 },
    );
  }

  let rawText: string;
  let source: "pasted" | "url";
  let sourceUrl: string | null = null;

  if ("url" in parsed.data) {
    source = "url";
    sourceUrl = parsed.data.url;
    try {
      const res = await fetch(parsed.data.url, {
        signal: AbortSignal.timeout(10000),
        headers: { "user-agent": "PraxisBot/1.0" },
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      rawText = htmlToText(await res.text()).slice(0, 40000);
    } catch {
      return Response.json(
        { error: "Couldn't fetch that URL. Paste the text instead." },
        { status: 422 },
      );
    }
  } else {
    source = "pasted";
    rawText = parsed.data.rawText;
  }

  if (rawText.length < 40) {
    return Response.json(
      { error: "That job description is too short to analyse." },
      { status: 422 },
    );
  }

  const structured = await extractJd(rawText, session.userId);
  const jd = await createJd({
    userId: session.userId,
    source,
    sourceUrl,
    rawText,
    structuredJson: structured,
  });

  await recordEvent("jd_provided", {
    userId: session.userId,
    properties: { jd_id: jd.id, source },
  });
  log.info("JD extracted", { jd_id: jd.id, source });

  return Response.json({ jd });
});
