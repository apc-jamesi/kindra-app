import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { guestEnabled, guestName, guestPasscodeMatches, isGuestRole } from "@/lib/guest";
import { userIdForEmail } from "@/lib/userDirectory";

/**
 * Microsoft Entra ID sign-in (Auth.js). Settings in .env:
 *   ENTRA_TENANT_ID      Directory (tenant) ID
 *   ENTRA_CLIENT_ID      Application (client) ID
 *   ENTRA_CLIENT_SECRET  Client secret value
 *   AUTH_SECRET          random string that signs the session cookie
 * Redirect URI registered in Entra: <site>/api/auth/callback/microsoft-entra-id
 *
 * Optional guest demo sign-in (lib/guest.ts, docs/adr/0009): KINDRA_GUEST_PASSCODE, 8+ characters.
 */
const tenantId = process.env.ENTRA_TENANT_ID?.trim();

declare module "next-auth" {
  interface Session {
    /** Set only for a guest demo session: the Kindra user the guest acts as. */
    guestRole?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    MicrosoftEntraID({
      clientId: process.env.ENTRA_CLIENT_ID?.trim(),
      clientSecret: process.env.ENTRA_CLIENT_SECRET?.trim(),
      // Must match Microsoft's published issuer exactly (no trailing slash), so it is built here rather than typed in .env.
      issuer: tenantId ? `https://login.microsoftonline.com/${tenantId}/v2.0` : undefined,
      // Replaces the default profile handler, which also downloads the profile photo into the session cookie.
      profile: (p) => ({ id: p.sub, name: p.name, email: (p.email || p.preferred_username || "").toLowerCase() }),
    }),
    Credentials({
      id: "guest",
      name: "Guest demo",
      credentials: { passcode: {}, role: {} },
      authorize: async ({ passcode, role }) => {
        if (!guestEnabled() || !isGuestRole(role)) return null;
        if (!guestPasscodeMatches(passcode)) {
          await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
          return null;
        }
        return { id: `guest:${role}`, name: guestName(role), email: null };
      },
    }),
  ],
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/signin", error: "/signin" },
  trustHost: true,
  callbacks: {
    // Only people listed in KINDRA_USER_EMAILS may sign in with Microsoft; guests were checked in authorize().
    signIn: ({ user, account }) => (account?.provider === "guest" ? true : Boolean(userIdForEmail(user.email))),
    jwt: ({ token, user, account }) => {
      if (account) token.guestRole = account.provider === "guest" ? user.id?.slice("guest:".length) : undefined;
      return token;
    },
    session: ({ session, token }) => {
      if (typeof token.guestRole === "string") session.guestRole = token.guestRole;
      return session;
    },
  },
});
