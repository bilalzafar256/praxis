import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-request context propagated through every downstream call (DB, LLM, Inngest
 * steps) so every log line can be stitched back to one user action. This is the
 * single most important piece of the logging design (see PRD).
 *
 * Note: this module imports `node:async_hooks` and therefore must only be used
 * from the Node.js runtime (route handlers, server components, instrumentation,
 * CLI) — never from Edge middleware. Middleware instead mints the request id and
 * passes it forward on the `x-request-id` header.
 */
export interface RequestContext {
  requestId: string;
  userId?: string;
  sessionId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Run `fn` with the given request context active. */
export function withRequestContext<T>(
  context: RequestContext,
  fn: () => T,
): T {
  return storage.run(context, fn);
}

/** The active request context, if any. */
export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Attach the resolved user id to the active context (e.g. after auth). */
export function setContextUser(userId: string): void {
  const ctx = storage.getStore();
  if (ctx) {
    ctx.userId = userId;
  }
}

/** Attach the active session id to the context. */
export function setContextSession(sessionId: string): void {
  const ctx = storage.getStore();
  if (ctx) {
    ctx.sessionId = sessionId;
  }
}
