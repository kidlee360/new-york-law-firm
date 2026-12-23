# Step 1: putting it live

The database change and the new app code need each other. The old app stops working once
the SQL has run, so do steps 3 and 4 back to back, when nobody is using the app.

## Before
1. **Back up the database** (Supabase > Database > Backups, or `supabase db dump`). There is no automatic undo.
2. Check the staff list. Everyone here keeps staff access, so remove anyone you don't recognise:
   ```sql
   select email, role from public.profiles where role <> 'client';
   ```
   You need at least one admin. To make yourself one:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

## Go live
3. In Supabase's SQL Editor, run the whole of
   `supabase/migrations/20261223000000_step1_foundation.sql`. If it reports an error, nothing was changed.
   **Do not run the `baseline` file.** It is only for a brand-new, empty project.
4. Deploy the new code with these settings on the server (see `.env.example`):
   - `SUPABASE_SECRET_KEY`: from Supabase > Project Settings > API. It bypasses every access rule, so never
     commit it or give it a `NEXT_PUBLIC_` name.
   - `SITE_URL`: the app's public address, e.g. `https://app.yourfirm.com`.
   - `RESEND_API_KEY` and `EMAIL_FROM`: optional. Without them you copy invitation links by hand.
5. In Supabase > Authentication: keep **new sign-ups off** and **Confirm email on**. Invitations still work.

## After
6. Name the firm: `update public.firms set name = 'Your Firm LLP';`
7. Open **Staff** as an admin and invite people. On each case, check **Assigned Staff**.
   Existing cases start out assigned to whoever created them.
8. Existing notes and documents all start as internal. Share the ones clients should see.

## Who can do what

| | Admin | Attorney | Paralegal | Client |
|---|---|---|---|---|
| See cases | All in the firm | Assigned | Assigned | Their own |
| Open a case | Yes | Yes | Yes, unless there is a possible conflict | No |
| Edit case, notes, documents | Yes | Assigned | Assigned | No |
| Invite the client | Yes | Assigned | Assigned | No |
| Assign staff, invite staff, delete a case | Yes | No | No | No |
| See notes and documents | All | Assigned | Assigned | Shared ones only |

The database enforces this table, not only the screens.

## For an attorney to confirm
- Maintenance: 30% of payor less 20% of payee, or 20% less 25% when the payor also pays child support
  to the payee; capped at 40% of combined income less the payee's income (DRL §236(B)(6)).
- 2026 figures: $241,000 maintenance cap, $193,000 child support cap, $21,546 self-support reserve.
- Simplifications: maintenance uses gross income; child support deducts a flat 7.65% for FICA, doesn't move
  maintenance between the parents' incomes, and has no low-income adjustment.
- The service deadline is 120 days after filing and isn't moved for weekends or holidays.

## Tests
- `pnpm test`: legal calculations and dates.
- `pnpm test:db`: every access rule, in a throwaway Postgres (needs Postgres 15+; on Windows use WSL).
