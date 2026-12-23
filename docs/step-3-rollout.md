# Step 3: putting guided intake live

Run the database change **first**, then deploy. It only adds things, so the app that is
already live keeps working in between. The new app doesn't work without it.

1. Back up the database.
2. In Supabase's SQL Editor, run the whole of `supabase/migrations/20261224000000_step3_intake.sql`.
   If it reports an error, nothing was changed.
3. Merge to `main`. No new settings are needed.
4. Check it: start a new case, type a name, go to **Cases**, and look for it under
   "Unfinished new cases". Then discard it.

## Good to know
- A draft is visible to whoever started it, and to admins. When an admin finishes someone's
  draft, both are assigned to the case.
- Drafts hold personal details and stay until they are opened as a case or discarded.
- The conflict check searches cases, not drafts. Two drafts for opposite spouses are caught
  when the second one is opened.
- Estimates need both incomes. Only the higher earner can owe guideline maintenance, so the
  form works out who pays.
