import "server-only";
import { OAuth2Client } from "google-auth-library";

/**
 * Sends plain-text email through the Gmail API as the Google account behind the OAuth refresh token.
 * Needs the gmail.send scope on that token (see scripts/drive-token.mjs) and the Gmail API enabled in the project.
 */
const header = (s: string) => `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;

export async function sendEmail({ to, subject, text }: { to: string; subject: string; text: string }): Promise<string> {
  const client = new OAuth2Client(process.env.GOOGLE_OAUTH_CLIENT_ID, process.env.GOOGLE_OAUTH_CLIENT_SECRET);
  client.setCredentials({ refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN });
  const token = (await client.getAccessToken()).token;
  if (!token) throw new Error("Google did not return an access token.");

  const mime = [
    `To: ${to}`,
    `Subject: ${header(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(text, "utf8").toString("base64"),
  ].join("\r\n");

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? `Gmail returned ${res.status}`);
  return json.id as string;
}
