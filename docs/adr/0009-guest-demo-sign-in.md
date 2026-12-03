# ADR 0009: Guest demo sign-in

- Status: Accepted (2026-12-03)
- Context: The owner demos Kindra live and wants the audience to try it afterwards. Sign-in is Microsoft Entra only, and
  only emails listed in `KINDRA_USER_EMAILS` get in (ADR 0004, `auth.ts`), so visitors can't open the app. The owner
  asked for a guest login where visitors pick Adviser A, Adviser B, the guidance counselor or the guidance head.
- Decision: an Auth.js Credentials provider named `guest`, next to Entra (`auth.ts`, `lib/guest.ts`).
  - **Passcode.** Guest access exists only while `KINDRA_GUEST_PASSCODE` is set (8 or more characters). The sign-in page
    then shows a **Guest demo** box: the passcode, then one of four role buttons. A wrong passcode waits one second and
    shows "That guest passcode isn't right". Removing the variable turns guest access off, including for guests already
    signed in, because `signedInUser()` checks it on every request.
  - **Roles.** Only `adviser-a`, `adviser-b`, `counselor` and `guidance-head`. A guest is that Kindra user for access
    (an Adviser A guest still can't open 12-ABM records), under the name `Guest · <role>`, so the audit log, alert cards
    and action items always show a guest acted. The header shows **Guest demo, acting as** with a role menu and
    **Switch**; switching re-signs in on the server with the passcode from the environment, so the passcode never
    reaches the browser.
  - **No outside sends.** Guests can use every button, but nothing leaves Kindra:
    - Gmail: alerts raised by a guest send no email, at raise time or on escalation (`isGuestName(alert.raisedBy)`);
      the audit log records `email not sent`.
    - Google Drive, Google Sheets and Telegram: the manual routes return 403 for guests, the buttons are disabled with
      "Off in the guest demo", and approving a report or changing an item doesn't update the Sheet or save to Drive.
    - SMS stays simulated, as for everyone (ADR 0003). The footer shows configured sends as "off for guests".
  - **Live AI stays on** for guests (drafting and transcription), at the owner's request. The passcode limits who can use
    it.
- Consequences:
  - Guests change the same data as real users (alerts, approvals, statuses, due dates). Reset it before a pitch if needed
    (DEMO_GUIDE.md).
  - Guest-made changes reach Google Sheets the next time a real user updates that section's sheet, because the sheet is a
    copy of Kindra's data.
  - The Hermes Telegram bot reads the same data, so it can list items a guest created or changed.
  - A shared passcode is weaker than Microsoft sign-in. Use it only with fictional data, choose a new one for each event,
    and remove it from Vercel when the demo is over.
- Checked (local, 2026-12-03): 16 HTTP checks (passcode refused or accepted, each role's access, the guest name, the 403s
  for Drive, Sheets and Telegram, the switched-off buttons, the agent API unaffected) and a headless Edge run of the
  sign-in, the header **Switch** and a 390 px phone width.
