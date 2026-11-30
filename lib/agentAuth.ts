import "server-only";
import { timingSafeEqual } from "crypto";
import { USERS } from "./seed";
import type { User } from "./types";

/**
 * Access for the Hermes agent (see docs/adr/0004). The agent API sits outside the Entra session middleware and
 * accepts only `Authorization: Bearer <KINDRA_AGENT_TOKEN>`. The token acts as exactly one Kindra adviser,
 * KINDRA_AGENT_USER, with that adviser's normal access rules. Counselor and guidance-head accounts are refused,
 * because they can open every student. Rotate the token to revoke access.
 */
export const MIN_AGENT_TOKEN_LENGTH = 32;

export type AgentAccess = { ok: true; user: User; actor: string } | { ok: false; status: 401 | 503; error: string };

export function agentAccess(req: Request): AgentAccess {
  const token = process.env.KINDRA_AGENT_TOKEN ?? "";
  const user = USERS.find((u) => u.id === process.env.KINDRA_AGENT_USER?.trim());
  if (token.length < MIN_AGENT_TOKEN_LENGTH || !user || user.role !== "adviser") {
    return { ok: false, status: 503, error: "Agent access is not configured." };
  }
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const valid = given.length === token.length && timingSafeEqual(Buffer.from(given), Buffer.from(token));
  if (!valid) return { ok: false, status: 401, error: "Invalid agent token." };
  return { ok: true, user, actor: `Hermes agent for ${user.name}` };
}
