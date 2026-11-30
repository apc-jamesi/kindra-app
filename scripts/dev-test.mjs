// Starts `next dev` for automated tests with outbound integrations switched off, so tests that change local data
// never rewrite the shared Google Sheets or send Gmail alerts. Values set here win over .env (Next.js never
// overwrites a variable that is already set). Usage: npm run dev:test
import { spawn } from "node:child_process";

const env = { ...process.env, SHEETS_TRACKER: "off", GMAIL_ALERTS: "off" };
const child = spawn("npx", ["next", "dev"], { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
