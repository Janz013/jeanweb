# Setting up booking emails

Until an email account is connected, the website **does not send emails**. It only writes them to the backend terminal as `[mailer] (not sent)`. Bookings still work.

## Option A: the agency's Gmail account (quickest)

Gmail allows about 500 emails a day, which is plenty for a small agency.

1. Sign in to the agency's Gmail account.
2. Turn on **2-Step Verification**: Google Account → Security → 2-Step Verification.
3. Create an **App Password**: Google Account → Security → 2-Step Verification → App passwords (or go to https://myaccount.google.com/apppasswords). Name it "Booking website". Google shows a 16-letter password once, so copy it.
4. Open `backend/.env` and set these lines. Use the agency's Gmail address and the App Password, not the normal Gmail password:

   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=the-agency-address@gmail.com
   SMTP_PASS=the16letterapppassword
   MAIL_FROM="Your Travel Agency <the-agency-address@gmail.com>"
   ADMIN_NOTIFY_EMAILS=the-agency-address@gmail.com
   ```

   `ADMIN_NOTIFY_EMAILS` is who gets the "new reservation" alert. Separate several addresses with commas.

5. Restart the backend. You should see `[mailer] SMTP ready (smtp.gmail.com): booking emails will be sent.`
6. Send a test: in `backend/`, run `node scripts/test-email.js your-own@email.com`. Check the inbox, and the spam folder the first time.

Never commit `backend/.env` or share the App Password. If it leaks, delete it on the App passwords page and create a new one.

## Option B: an email-sending service (recommended for the live website)

Services such as **Brevo** (free tier: 300 emails a day) or **Resend** deliver more reliably and land in spam less often, especially once the agency has its own domain. Each gives you SMTP settings (host, port, username and password, or an API key used as the password). Put those in the same `SMTP_*` lines, then restart and test as above.

## Troubleshooting

| Message | Fix |
|---|---|
| `SMTP login FAILED (EAUTH)` | Use the App Password, not the normal password. `SMTP_USER` must be the full address. |
| `ETIMEDOUT` / `ECONNECTION` | The network or antivirus may block the port. Try `SMTP_PORT=587` with `SMTP_SECURE=false`. |
| Test email arrives in spam | Mark it "Not spam" once. For the live site, use Option B with the agency's own domain. |
