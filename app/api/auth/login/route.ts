import { z } from "zod";

import { verifyPassword } from "@/lib/auth/password";
import {
  isRateLimited,
  registerFailure,
  resetAttempts,
} from "@/lib/auth/rate-limit";
import { getSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/repositories/events";
import {
  findActiveUserByUsername,
  updateLastLogin,
} from "@/lib/db/repositories/users";
import { withApiRoute } from "@/lib/observability/api";
import { setContextUser } from "@/lib/observability/context";
import { logger } from "@/lib/observability/logger";

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(200),
});

export const POST = withApiRoute("auth.login", async (req) => {
  const log = logger.child("auth.login");

  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const { username, password } = parsed.data;
  const key = username.toLowerCase();

  if (isRateLimited(key)) {
    log.warn("Login rate limited", { username });
    return Response.json(
      { error: "Too many attempts. Try again in a few minutes." },
      { status: 429 },
    );
  }

  const user = await findActiveUserByUsername(username);
  const passwordOk =
    user !== undefined && (await verifyPassword(password, user.passwordHash));

  if (!user || !passwordOk) {
    registerFailure(key);
    await recordEvent("login_failed", { properties: { username } });
    log.info("Failed login attempt", { username });
    return Response.json(
      { error: "Invalid username or password." },
      { status: 401 },
    );
  }

  resetAttempts(key);
  setContextUser(user.id);

  const session = await getSession();
  session.userId = user.id;
  session.username = user.username;
  session.role = user.role;
  await session.save();

  await updateLastLogin(user.id);
  await recordEvent("login", { userId: user.id });
  log.info("User logged in", { username: user.username });

  return Response.json({ ok: true });
});
