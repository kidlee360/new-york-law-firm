# Step 5: turning on email

There is no database change. Merging is safe at any time: until email is set up, links are
copied and sent by hand, as before.

## Now, without a domain (test mode)
1. In Vercel, under Settings > Environment Variables, check that `RESEND_API_KEY` is there
   for Production.
2. Add `CRON_SECRET` for **Production**: any long random text, such as one from a password
   generator. It stops strangers from triggering the reminders.
3. Merge to `main`, which deploys the app with the new setting.
4. As an admin, open **Staff**, and under **Email** press **Send me a test email**.

In test mode, Resend only delivers to the address your Resend account was opened with.
Everyone else's links still have to be copied and sent by hand.

## Later, once the firm has a domain
1. In Resend, add the domain and create the DNS records it shows you.
2. In Vercel, add `EMAIL_FROM` for Production, such as `Smith Law <cases@smithlaw.com>`.
3. Redeploy, and send yourself another test email.

## What gets sent
| Email | To | When |
| --- | --- | --- |
| Invitation or password link | The person it's for | An admin or staff member creates it |
| Forgotten password | The account holder | They ask for it, at most every 5 minutes |
| Something new in your case | The client | A note or document is shared, at most once an hour per case |
| Deadlines | Staff assigned to the case, or admins if nobody is | 7, 3 and 1 days before, and on the day. Overdue ones on Mondays |

- Emails never include names, notes or document titles. Reminders do include the case
  number and what the deadline is for.
- Reminders go out once a day, between 6 and 8 in the morning New York time. They are a
  backup, not a replacement for the firm's own calendar.
