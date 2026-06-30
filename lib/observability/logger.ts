import { Axiom } from "@axiomhq/js";
import {
  AxiomJSTransport,
  ConsoleTransport,
  Logger,
  type Transport,
} from "@axiomhq/logging";

import { getRequestContext } from "./context";

/**
 * A single structured logger imported everywhere (PRD layer one). Every line
 * carries timestamp, level, message, request_id, user_id, session_id, component
 * and arbitrary structured fields.
 *
 * Graceful degradation: when AXIOM_TOKEN/AXIOM_DATASET are absent (local dev,
 * or before you provision Axiom) it logs structured output to the console and
 * sends nothing externally. Add the env vars to light up Axiom — no code change.
 */

type Fields = Record<string, unknown>;

function buildTransports(): [Transport, ...Transport[]] {
  const token = process.env.AXIOM_TOKEN;
  const dataset = process.env.AXIOM_DATASET;
  const console = new ConsoleTransport({
    prettyPrint: process.env.NODE_ENV !== "production",
  });

  if (token && dataset) {
    const axiom = new Axiom({ token, orgId: process.env.AXIOM_ORG_ID });
    return [new AxiomJSTransport({ axiom, dataset }), console];
  }
  return [console];
}

const base = new Logger({ transports: buildTransports() });

export const axiomEnabled = Boolean(
  process.env.AXIOM_TOKEN && process.env.AXIOM_DATASET,
);

/** Merge the active request context into every log line's fields. */
function withContext(fields?: Fields): Fields {
  const ctx = getRequestContext();
  return {
    request_id: ctx?.requestId,
    user_id: ctx?.userId,
    session_id: ctx?.sessionId,
    ...fields,
  };
}

function serializeError(err: unknown): Fields {
  if (err instanceof Error) {
    return { error_name: err.name, error_message: err.message, stack: err.stack };
  }
  return { error: String(err) };
}

export interface AppLogger {
  debug(message: string, fields?: Fields): void;
  info(message: string, fields?: Fields): void;
  warn(message: string, fields?: Fields): void;
  error(message: string, error?: unknown, fields?: Fields): void;
  fatal(message: string, error?: unknown, fields?: Fields): void;
  /** Bind a `component` to every line from the returned logger. */
  child(component: string): AppLogger;
  /** Flush buffered transports (call at the end of serverless handlers). */
  flush(): Promise<void>;
}

function make(component?: string): AppLogger {
  const tag = (fields?: Fields): Fields =>
    withContext(component ? { component, ...fields } : fields);

  return {
    debug: (message, fields) => base.debug(message, tag(fields)),
    info: (message, fields) => base.info(message, tag(fields)),
    warn: (message, fields) => base.warn(message, tag(fields)),
    error: (message, error, fields) =>
      base.error(message, tag({ ...serializeError(error), ...fields })),
    // @axiomhq/logging has no `fatal`; record it as an error tagged severity=fatal.
    fatal: (message, error, fields) =>
      base.error(message, tag({ severity: "fatal", ...serializeError(error), ...fields })),
    child: (childComponent) =>
      make(component ? `${component}.${childComponent}` : childComponent),
    flush: () => base.flush(),
  };
}

export const logger = make();
