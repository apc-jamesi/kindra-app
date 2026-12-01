# ADR 0005: Adopt shadcn/ui one flow at a time, starting with status-change toasts

- Status: Accepted (2026-12-01)
- Context: Kindra had no component library. Its shared styles are Tailwind v4 utilities in `app/globals.css` (`field`, `btn-*`, `card`, `chip`) on APC brand tokens, with Raleway and Montserrat. Feedback was inline text only. Changing a follow-up's status gave no confirmation: on Reminders a "Done" item just disappeared, with no undo. A failure showed at the top of the table, which can be off-screen.
- Decision:
  - **Library and base.** Use shadcn/ui on the **Radix** base (`components.json` style `radix-nova`), adding components only when a flow needs them. Toasts use **Sonner**, which shadcn recommends on Radix.
  - **First flow.** Changing a follow-up's status (`components/ActionItemsTable.tsx`, used on Reminders, case and student pages):
    - success: a toast "Marked <status>" with the action and an **Undo** (8 s);
    - Undo: one more toast "Back to <status>";
    - failure: an error toast, with the inline message kept as the durable record;
    - one toast id per item, so repeated changes replace rather than stack.

    The native `<select>` stays. One `<Toaster>` sits in `app/layout.tsx`: bottom-right, close button, at most 3 visible, a polite live region, Alt+T to reach it.
  - **Kept from `shadcn init`:** `components.json`, `lib/utils.ts` (`cn`), `@import "tw-animate-css"`, `@import "shadcn/tailwind.css"` (keyframes, data-state variants and utilities only), and `@custom-variant dark (&:is(.dark *))`. Dark variants apply only under a `.dark` class, which Kindra never sets, so shadcn parts never turn dark with the OS.
  - **Removed from what `shadcn init` wrote**, because each would have changed the existing look:
    - the Geist font on `<html>` and the `--font-sans` override;
    - the radius scale (`--radius-md` would have changed every `rounded-md`);
    - the global base layer (border, outline, background and font on every element);
    - the neutral, dark, chart and sidebar palettes.
  - **Colours.** shadcn's semantic tokens (`--background`, `--primary`, `--popover`, `--border`, `--ring`, …) are mapped to the APC values in `:root`: canvas, ink, brand, white, line, gold, late-text. They are exposed through `@theme inline`. `--radius` is 0.375rem.
  - **`components/ui/sonner.tsx`** is fixed to light, uses Raleway (Sonner otherwise sets a system font) and colours icons with the APC ok, warn and late tokens. `next-themes` was removed.
- Consequences:
  - New dependencies: `sonner`, `radix-ui`, `lucide-react`, `class-variance-authority`, `cn`, `tw-animate-css`, and `shadcn` (its CSS file is imported).
  - Later shadcn components (dialog, dropdown, …) inherit the APC mapping. Each new component's generated file and any CSS the CLI writes must be reviewed against this ADR before merging. Never run `shadcn init` again, and never accept its `globals.css` changes as they are.
- Verified (headless Microsoft Edge driven over the DevTools protocol against local Kindra, adviser A session):
  - Before and after screenshots were pixel-identical for Reminders, the student page and Reminders at phone width. The case page differed only in one audit-trail line created by the test visit.
  - Keyboard: a status change by keyboard showed the toast, and Undo was reached and pressed by keyboard and restored the status.
  - A simulated 403 showed the error toast plus the inline message.
  - Two quick changes gave two toasts.
  - At phone width with reduced motion, the toast stays inside the viewport with no transition.
