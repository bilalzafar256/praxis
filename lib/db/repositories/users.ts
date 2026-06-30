import { and, eq, isNull } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { users, type NewUser, type User } from "@/lib/db/schema";

/**
 * Repository for the `users` table. Per the PRD, no raw Drizzle queries live in
 * routes/actions — every table access goes through a typed function here.
 */

/** Look up a login-eligible (non-deleted) user by username. */
export async function findActiveUserByUsername(
  username: string,
): Promise<User | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.username, username), isNull(users.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function findUserById(id: string): Promise<User | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function createUser(
  input: Pick<NewUser, "username" | "passwordHash"> &
    Partial<Pick<NewUser, "role">>,
): Promise<User> {
  const db = getDb();
  const [row] = await db.insert(users).values(input).returning();
  if (!row) {
    throw new Error("Failed to create user.");
  }
  return row;
}

export async function updateLastLogin(id: string): Promise<void> {
  const db = getDb();
  await db
    .update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.id, id));
}
