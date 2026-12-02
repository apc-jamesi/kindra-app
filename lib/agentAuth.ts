import "server-only";
import { timingSafeEqual } from "crypto";
import { USERS } from "./seed";
import type { User } from "./types";

/**
 * Access for the Hermes agent (see docs/adr/0004). The agent API sits outside the Entra session middleware and
 * accepts only `Authorization: Bearer <KINDRA_AGENT_TOKEN>`.
 *
 * Who the agent acts for (ADR 0004 addendum, 2026-12-02):
 *  - With `X-Kindra-Telegram-User: <Telegram user ID>`, the Kindra user mapped to that ID in KINDRA_TELEGRAM_USERS
 *    ("<telegram id>=<kindra user id>,…", kept on Vercel, never in the repo), with that user's normal access rules,
 *    whatever their role. The Hermes plugin sends the sender's ID as verified by Telegram, never a value the model
 *    chose. An ID that is not mapped is refused (403).
 *  - Without the header (command line, older clients), KINDRA_AGENT_USER, which must be an adviser: counselor and
 *    guidance-head accounts can open every student, so they are never the unattended default.
 * Rotate the token to revoke access for everyone; remove an ID from the mapping to revoke one person.
 */
export const MIN_AGENT_TOKEN_LENGTH = 32;
export const TELEGRAM_USER_HEADER = "x-kindra-telegram-user";

export type AgentAccess = { ok: true; user: User; actor: string } | { ok: false; status: 401 | 403 | 503; error: string };

/** KINDRA_TELEGRAM_USERS: "<telegram id>=<kindra user id>" pairs, comma-separated. */
function telegramUsers(): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of (process.env.KINDRA_TELEGRAM_USERS ?? "").split(",")) {
    const [tg, uid] = pair.split("=").map((s) => s?.trim());
    if (tg && uid && /^\d{1,20}$/.test(tg)) map.set(tg, uid);
  }
  return map;
}

export function agentAccess(req: Request): AgentAccess {
  const token = process.env.KINDRA_AGENT_TOKEN ?? "";
  if (token.length < MIN_AGENT_TOKEN_LENGTH) return { ok: false, status: 503, error: "Agent access is not configured." };
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const valid = given.length === token.length && timingSafeEqual(Buffer.from(given), Buffer.from(token));
  if (!valid) return { ok: false, status: 401, error: "Invalid agent token." };

  const telegramId = req.headers.get(TELEGRAM_USER_HEADER)?.trim();
  if (telegramId !== undefined && telegramId !== "") {
    const user = USERS.find((u) => u.id === telegramUsers().get(telegramId));
    if (!user) {
      return { ok: false, status: 403, error: "This Telegram account isn't linked to a Kindra user. Ask the Kindra owner to add it." };
    }
    return { ok: true, user, actor: `Hermes agent for ${user.name}` };
  }

  const user = USERS.find((u) => u.id === process.env.KINDRA_AGENT_USER?.trim());
  if (!user || user.role !== "adviser") return { ok: false, status: 503, error: "Agent access is not configured." };
  return { ok: true, user, actor: `Hermes agent for ${user.name}` };
}
