/**
 * Guest demo sign-in (docs/adr/0009). With KINDRA_GUEST_PASSCODE set (8+ characters), the sign-in page offers a guest
 * login: the passcode, then one of four Kindra users to act as. Guests use the same data as everyone else, but nothing
 * they do is sent outside Kindra (no Gmail, Google Drive, Google Sheets or Telegram). Removing the passcode turns guest
 * access off, including for guests already signed in.
 * Kept free of server-only imports so the middleware (through auth.ts) can use it.
 */
export const GUEST_ROLES = ["adviser-a", "adviser-b", "counselor", "guidance-head"] as const;
export type GuestRole = (typeof GUEST_ROLES)[number];

export const GUEST_ROLE_LABELS: Record<GuestRole, string> = {
  "adviser-a": "Adviser A",
  "adviser-b": "Adviser B",
  counselor: "Guidance counselor",
  "guidance-head": "Guidance head",
};

/** Guests act under this name, so the audit log and records always show that a guest did it. */
const GUEST_PREFIX = "Guest · ";
export const guestName = (role: GuestRole) => `${GUEST_PREFIX}${GUEST_ROLE_LABELS[role]}`;
export const isGuestName = (name: string | null | undefined) => Boolean(name?.startsWith(GUEST_PREFIX));

export const isGuestRole = (v: unknown): v is GuestRole => typeof v === "string" && (GUEST_ROLES as readonly string[]).includes(v);

const passcode = () => process.env.KINDRA_GUEST_PASSCODE?.trim() ?? "";
export const guestEnabled = () => passcode().length >= 8;

/** Constant-time comparison (runs in the Edge middleware bundle too, so no node:crypto). */
export function guestPasscodeMatches(input: unknown): boolean {
  const expected = passcode();
  if (!guestEnabled() || typeof input !== "string") return false;
  const given = input.trim();
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) diff |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** What guests see instead of an outside send. */
export const GUEST_NO_SEND = "Off in the guest demo: guests never send anything outside Kindra.";
