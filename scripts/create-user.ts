/**
 * CLI: create a manually-provisioned user.
 *
 *   pnpm user:create <username> [--admin]
 *
 * Prompts for a password (hidden), hashes it with bcrypt, and inserts the row.
 * There is no public signup by design (see PRD auth section).
 */
import { config } from "dotenv";

// Load env before anything touches the DB client.
config({ path: ".env.local" });

import readline from "node:readline";
import { Writable } from "node:stream";

import { hashPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/db";
import { createUser, findActiveUserByUsername } from "@/lib/db/repositories/users";

function prompt(query: string, { hidden = false } = {}): Promise<string> {
  const mutable = new Writable({
    write(chunk, _encoding, callback) {
      if (!(mutable as unknown as { muted: boolean }).muted) {
        process.stdout.write(chunk);
      }
      callback();
    },
  });
  (mutable as unknown as { muted: boolean }).muted = false;

  const rl = readline.createInterface({
    input: process.stdin,
    output: mutable,
    terminal: true,
  });

  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      if (hidden) {
        process.stdout.write("\n");
      }
      resolve(answer.trim());
    });
    if (hidden) {
      (mutable as unknown as { muted: boolean }).muted = true;
    }
  });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local first.");
  }

  const args = process.argv.slice(2);
  const isAdmin = args.includes("--admin");
  let username = args.find((a) => !a.startsWith("--"));

  if (!username) {
    username = await prompt("Username: ");
  }
  if (!username) {
    throw new Error("Username is required.");
  }

  const existing = await findActiveUserByUsername(username);
  if (existing) {
    throw new Error(`User "${username}" already exists.`);
  }

  // Non-interactive path (CI / automation): take the password from
  // PRAXIS_PASSWORD when stdin isn't a TTY, so the hidden prompt is skipped.
  let password: string;
  if (!process.stdin.isTTY) {
    password = (process.env.PRAXIS_PASSWORD ?? "").trim();
    if (!password) {
      throw new Error(
        "Non-interactive shell: set PRAXIS_PASSWORD to the desired password.",
      );
    }
  } else {
    password = await prompt("Password (min 8 chars): ", { hidden: true });
    const confirm = await prompt("Confirm password: ", { hidden: true });
    if (password !== confirm) {
      throw new Error("Passwords do not match.");
    }
  }

  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const passwordHash = await hashPassword(password);
  const user = await createUser({
    username,
    passwordHash,
    role: isAdmin ? "admin" : "user",
  });

  // Neon's HTTP driver has no persistent connection to close.
  void getDb();

  console.log(
    `\n✓ Created ${user.role} "${user.username}" (id: ${user.id})`,
  );
}

main().catch((err) => {
  console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
