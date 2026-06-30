import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

/**
 * Lazy singleton Drizzle client over Neon's serverless HTTP driver — the right
 * choice for serverless functions (no pooled TCP connections to leak). The
 * client is created on first use and cached on the module, which survives warm
 * invocations within a single serverless instance.
 */
let cached: ReturnType<typeof create> | undefined;

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set.");
  }
  const sql = neon(url);
  return drizzle({ client: sql, schema, casing: "snake_case" });
}

export function getDb() {
  if (!cached) {
    cached = create();
  }
  return cached;
}

export { schema };
