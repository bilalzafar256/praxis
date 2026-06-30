import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Load .env.local for local dev; on Vercel the env is already present.
config({ path: ".env.local" });

// `generate` only reads the schema and never connects, so a placeholder is fine
// there. `migrate`/`push`/`studio` will fail loudly against the placeholder,
// which is the desired signal that DATABASE_URL is missing.
const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://placeholder:placeholder@localhost:5432/placeholder";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
  casing: "snake_case",
  verbose: true,
  strict: true,
});
