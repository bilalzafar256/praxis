import { getSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/repositories/events";
import { withApiRoute } from "@/lib/observability/api";
import { setContextUser } from "@/lib/observability/context";
import { logger } from "@/lib/observability/logger";

export const POST = withApiRoute("auth.logout", async () => {
  const session = await getSession();
  const userId = session.userId;
  if (userId) {
    setContextUser(userId);
  }

  session.destroy();

  if (userId) {
    await recordEvent("logout", { userId });
  }
  logger.child("auth.logout").info("User logged out", { user_id: userId });

  return Response.json({ ok: true });
});
