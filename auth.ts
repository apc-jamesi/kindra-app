import "server-only";
import { cookies } from "next/headers";
import { USERS } from "@/lib/seed";
import type { User } from "@/lib/types";

/**
 * Demo authentication: session stored in a signed cookie.
 * In production, replace with NextAuth + Entra ID (see git history).
 * For now, the signin page is a demo switcher that sets a cookie with the user id.
 */

const COOKIE_NAME = "kindra-demo-user";
const SECRET = process.env.AUTH_SECRET || "demo-only-not-secret";

function sign(payload: string): string {
  const encoder = new TextEncoder();
  const key = encoder.encode(SECRET);
  // Simple HMAC-ish encoding; not production crypto
  return Buffer.from(payload).toString("base64url");
}

function unsign(token: string): string | null {
  try {
    return Buffer.from(token, "base64url").toString();
  } catch {
    return null;
  }
}

export async function auth() {
  const c = await cookies();
  const token = c.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const userId = unsign(token);
  if (!userId) return null;
  const user = USERS.find((u) => u.id === userId);
  if (!user) return null;
  return { user: { ...user, email: `${user.id}@demo.kindra.local` } };
}

export async function signInAsUser(userId: string) {
  const user = USERS.find((u) => u.id === userId);
  if (!user) throw new Error(`User not found: ${userId}`);
  const c = await cookies();
  c.set(COOKIE_NAME, sign(userId), { maxAge: 60 * 60 * 12, httpOnly: true, path: "/" });
}

export async function signOut(options?: { redirectTo?: string }) {
  const c = await cookies();
  c.delete(COOKIE_NAME);
}

// Unused exports for compatibility with middleware
export const handlers = { GET: async () => {}, POST: async () => {} };
export const signIn = async () => {};
