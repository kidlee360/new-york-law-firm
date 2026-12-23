# Step 4: putting the new case page live

Run the database change **first**, then deploy. It only adds things, so the app that is
already live keeps working in between. The new app doesn't work without it.

1. Back up the database.
2. In Supabase's SQL Editor, run the whole of `supabase/migrations/20261225000000_step4_case_page.sql`.
   If it reports an error, nothing was changed.
3. Merge to `main`. No new settings are needed.
4. Check it: open a case, look through the five tabs, and change something on Overview.

## Good to know
- Every existing case has its client as the plaintiff. If the firm represents the defendant,
  change **The client is the** on the case's People tab.
- **Deadlines the app sets.** Plaintiff: 120 days from filing to serve (CPLR 306-b). Both sides:
  the response is due 20 days after the defendant is handed the papers in New York, otherwise
  30 days after service is complete (CPLR 320, 3012). Weekends, holidays and extensions
  aren't worked out, so an attorney should confirm each date.
- "What's next" is worked out from what's on the case. Nothing on it is ticked by hand,
  except the response deadline, which is marked complete under Deadlines.
- Support figures on a case don't change by themselves. After editing incomes or children,
  use **Use these figures** on the Finances tab.
