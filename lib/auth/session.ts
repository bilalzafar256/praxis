import { getIronSession, type IronSession } from "iron-session";
import { cookies } from "next/headers";

import { sessionOptions, type SessionData } from "./session-config";

/**
 * Node-runtime session helper for route handlers and server components. Reads
 * the encrypted iron-session cookie via next/headers.
 */
export async function getSession(): Promise<IronSession<SessionData>> {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, sessionOptions);
}

export type { SessionData };
