import type { SessionOptions } from "iron-session";

/**
 * Session config shared between Edge middleware and Node route handlers. Kept
 * free of Node-only imports so it is safe to import from middleware.
 */
export interface SessionData {
  userId: string;
  username: string;
  role: "user" | "admin";
}

export const SESSION_COOKIE = "praxis_session";

export const sessionOptions: SessionOptions = {
  password: process.env.SESSION_PASSWORD ?? "",
  cookieName: SESSION_COOKIE,
  // 30-day rolling expiry; secure in production, httpOnly + sameSite=lax always.
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  },
};
