/**
 * CLI: change a user's role.
 *
 *   pnpm user:role <username> <user|admin>
 */
import { config } from "dotenv";

config({ path: ".env.local" });

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local first.");
  }
  const [username, role] = process.argv.slice(2);
  if (!username || (role !== "user" && role !== "admin")) {
    throw new Error("Usage: pnpm user:role <username> <user|admin>");
  }

  const db = getDb();
  const [updated] = await db
    .update(users)
    .set({ role })
    .where(eq(users.username, username))
    .returning({ id: users.id, username: users.username, role: users.role });

  if (!updated) {
    throw new Error(`User "${username}" not found.`);
  }
  console.log(`\n✓ ${updated.username} is now ${updated.role}`);
}

main().catch((err) => {
  console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
