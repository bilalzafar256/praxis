import { headers } from "next/headers";

import { withRequestContext } from "./context";

/**
 * Enter the request context inside a Server Component / Server Action, using the
 * request id minted by middleware (forwarded on x-request-id). Lets server-side
 * log lines join the same trace as the request's API calls.
 */
export async function withServerContext<T>(fn: () => Promise<T>): Promise<T> {
  const h = await headers();
  const requestId = h.get("x-request-id") ?? crypto.randomUUID();
  return withRequestContext({ requestId }, fn);
}
