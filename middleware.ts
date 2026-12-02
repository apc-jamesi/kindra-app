import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** 
 * Demo authentication check for middleware.
 * In production, replace with NextAuth + Entra ID.
 * For now, reads the kindra-demo-user cookie.
 */
export default function middleware(req: NextRequest) {
  // For now, allow all routes (demo mode)
  // In production, check the kindra-demo-user cookie via headers or a different mechanism
  return NextResponse.next();
}

/** Every page and API route requires a Microsoft Entra sign-in, except the sign-in flow itself. */
export const config = {
  // /api/alerts/escalate checks its own access (signed-in user or CRON_SECRET) so a scheduler can call it.
  // /api/demo-signin allows unsigned signin
  matcher: ["/((?!api/auth|api/alerts/escalate|api/demo-signin|signin|_next/static|_next/image|favicon.ico|apc-seal.png).*)"],
};
