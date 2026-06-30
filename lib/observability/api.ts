import type { NextRequest } from "next/server";

import { withRequestContext } from "./context";
import { logger } from "./logger";

/**
 * Wraps an API route handler with the PRD's error-handling discipline:
 *  - enter the AsyncLocalStorage context using the request id from middleware,
 *  - run the handler, logging any thrown error with full structured context,
 *  - re-throw so the framework returns the right status,
 *  - flush buffered log transports before the serverless invocation ends.
 */
export function withApiRoute(
  component: string,
  handler: (req: NextRequest) => Promise<Response>,
): (req: NextRequest) => Promise<Response> {
  return async (req: NextRequest) => {
    const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
    return withRequestContext({ requestId }, async () => {
      const log = logger.child(component);
      try {
        return await handler(req);
      } catch (err) {
        log.error("Unhandled error in route handler", err, {
          method: req.method,
          path: req.nextUrl.pathname,
        });
        throw err;
      } finally {
        await logger.flush();
      }
    });
  };
}
