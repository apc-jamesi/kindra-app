# Supabase Setup for Kindra

## Step 1: Get Your Credentials

1. Go to your **Supabase project dashboard**
2. Click **Settings** (bottom left)
3. Click **API** in the left sidebar
4. You'll see:
   - **Project URL** (e.g., `https://your-project.supabase.co`)
   - **Service Role Key** (marked as `service_role` or `anon_key`)

⚠️ **Copy the SERVICE ROLE KEY, not the anon key** — the app uses this on the server.

## Step 2: Add to `.env.local`

Open `.env.local` in your project and add:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
```

Make sure `DATABASE_URL` is **empty** (or removed) so the app uses Supabase instead of PostgreSQL.

## Step 3: Create the Database Schema

1. In your Supabase dashboard, click **SQL Editor** (left sidebar)
2. Click **New Query**
3. Copy the entire contents of `supabase/schema.sql` (from your Kindra project folder)
4. Paste it into the SQL editor
5. Click **Run**

The schema creates:
- `students` — adviser assignments, sensitivity levels, aliases for redaction
- `cases` — formal case reports with citations
- `action_items` — tasks with status and ownership
- `urgent_alerts` — crisis/urgent concerns raised by advisers
- `alert_messages` — simulated SMS/calls to counselor and family
- `contact_changes` — audit trail of phone number updates
- `audit_log` — every action (view, approval, status change, alert, decision)

Row-level security is enabled but has no policies yet, so the app can read/write everything with the service role key.

## Step 4: Restart Your App

Stop the dev server (Ctrl+C) and restart:

```bash
npm run dev
```

The app will:
- Connect to Supabase using your credentials
- Detect that the `students` table is empty
- Seed fictional demo data automatically (3 advisers, 8 students, sample cases)
- Show **Data: Supabase** in the header

## Verify It Works

1. Open http://localhost:3000 and sign in (demo switcher)
2. Check the header — it should say **Data: Supabase**
3. Navigate to the dashboard; you should see the same data as before
4. Click **Audit** to verify the log works

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `config.dataMode` is still `'local'` | Check that `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are both set in `.env.local`, restart the dev server |
| Connection timeout | Verify your SUPABASE_URL doesn't have trailing slashes; check that your project is active in Supabase dashboard |
| "Service role key not found" error | Copy the entire key from **Settings > API > Service Role Key**; don't add `Bearer ` prefix |
| Schema creation fails | Paste the ENTIRE `supabase/schema.sql` file; Supabase SQL Editor must run all 114 lines |
| Data disappears on restart | That's expected — the app only seeds data on first run (empty `students` table). Go back to `npm run db:reset` if you need a fresh demo. |

## Next Steps

- **Email on approval**: Guardian emails are staged in git; merge them when ready
- **Live SMS**: Switch `delivery = 'simulated'` to `'twilio'` or your provider when you're ready to send real messages
- **Real sign-in**: Set up Entra ID in `.env.local` (ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET, KINDRA_USER_EMAILS)
- **Test with live data**: You can now use Supabase instead of the local JSON file for all your development and testing

Happy coding! 🚀
