"use server";

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/repositories/events";
import { softDeleteAccount } from "@/lib/db/repositories/gdpr";
import { logger } from "@/lib/observability/logger";
import { withServerContext } from "@/lib/observability/server";

/** GDPR account deletion: cascading soft-delete, then sign out (PRD Phase 5). */
export async function deleteAccount(
  confirm: string,
): Promise<{ error: string } | void> {
  const session = await getSession();
  if (!session.userId) redirect("/login");
  if (confirm !== "DELETE") {
    return { error: 'Type "DELETE" to confirm.' };
  }

  const userId = session.userId;
  try {
    await withServerContext(async () => {
      await recordEvent("logout", { userId, properties: { reason: "account_deleted" } });
      await softDeleteAccount(userId);
      logger.child("account").info("Account soft-deleted", { user_id: userId });
    });
  } catch (err) {
    logger.child("account").error("Account deletion failed", err);
    return { error: "Couldn't delete your account. Please try again." };
  }

  session.destroy();
  redirect("/login?deleted=1");
}
