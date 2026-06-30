import type { NextRequest } from "next/server";

import { getSession } from "@/lib/auth/session";
import { findSessionById } from "@/lib/db/repositories/sessions";

/** Polled by the report page while an async evaluation is in flight. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await getSession();
  if (!auth.userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const session = await findSessionById(id, auth.userId);
  if (!session) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({
    status: session.status,
    ready: session.status === "completed" && session.reportJson != null,
  });
}
