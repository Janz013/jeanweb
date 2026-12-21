# Setting up booking emails

Until an email account is connected, the website **does not send emails**. It only writes them to the backend terminal as `[mailer] (not sent)`. Bookings still work.

Which option to use:

| Option | Needs a domain? | Works on Railway? |
|---|---|---|
| **A. Gmail API** (send as the agency's Gmail) | No | Yes |
| **B. Gmail App Password** (SMTP) | No | No (Railway blocks it); your own computer or a VPS only |
| **C. Resend** | Yes | Yes |

If more than one is set, Resend wins over the Gmail API, and the Gmail API wins over SMTP.

## Option A: the agency's Gmail, through the Gmail API (live website, no domain)

The website sends as the agency's Gmail (for example `on.it.palawantravelandtours@gmail.com`) over a normal web connection, so it works on Railway. Gmail allows about 500 emails a day. The website is only allowed to **send** email: it cannot read the inbox.

You do this once. It takes about 15 minutes.

### 1. Create a Google Cloud project

1. Open **https://console.cloud.google.com** and sign in with the **agency's Gmail**.
2. If asked, pick your country, tick the terms box and click **Agree and continue**.
3. At the top left, click the project picker (it may say **Select a project**) → **New project**.
4. Project name: `On-It website`. Click **Create**, wait a few seconds, then select the new project in the project picker.

### 2. Turn on the Gmail API

1. In the search bar at the top, type `Gmail API` and click the **Gmail API** result.
2. Click **Enable**.

### 3. Set up the sign-in screen

1. Click the menu (☰) at the top left → **APIs & Services** → **OAuth consent screen**. (Google may call this page **Google Auth Platform**.) Click **Get started**.
2. **App name:** `On-It website`. **User support email:** the agency's Gmail. Click **Next**.
3. **Audience:** choose **External**. Click **Next**.
4. **Contact information:** the agency's Gmail. Click **Next**, tick the agreement, then **Continue** → **Create**.
5. In the left menu, open **Audience**. Under **Publishing status**, click **Publish app** → **Confirm**. The status must say **In production**.

   > **Don't skip this.** While the status says "Testing", Google stops the website's access after **7 days** and emails stop. "In production" does not need Google's review for your own use. You will just see a "Google hasn't verified this app" warning once, in step 5 below.

### 4. Create the website's key

1. In the left menu, open **Clients** (or **Credentials**) → **Create client** (or **Create credentials → OAuth client ID**).
2. **Application type:** **Desktop app**. Name: `On-It website`. Click **Create**.
3. Google shows a **Client ID** and a **Client secret**. Click **Download JSON** as well, because newer Google pages show the secret only once. Keep them private.
4. Open `backend/.env` on your computer and add these two lines (paste your own values):

   ```
   GMAIL_CLIENT_ID=paste-the-client-id.apps.googleusercontent.com
   GMAIL_CLIENT_SECRET=paste-the-client-secret
   ```

### 5. Allow the website to send as the Gmail

1. In a terminal, in the `backend` folder, run:

   ```
   node scripts/gmail-setup.js
   ```

2. Your browser opens Google's sign-in page. Sign in with the **agency's Gmail**.
3. Google says **"Google hasn't verified this app"**. This is your own app, so click **Advanced** (or **Continue**) → **Go to On-It website**.
4. Tick **Send email on your behalf** if it has a box, and click **Continue**.
5. The browser says you can close it. The terminal shows four lines starting with `GMAIL_`.

### 6. Add the four values

1. In `backend/.env`, add `GMAIL_USER=` with the agency's Gmail address and `GMAIL_REFRESH_TOKEN=` with the value from the terminal. You already added the client ID and secret.
2. Check it on your computer: `node scripts/test-email.js your-own@email.com`. The email arrives from the agency's Gmail. Look in spam the first time.
3. On Railway: open your website box → **Variables** → **Raw Editor**, and add the same four lines:

   ```
   GMAIL_USER=on.it.palawantravelandtours@gmail.com
   GMAIL_CLIENT_ID=…
   GMAIL_CLIENT_SECRET=…
   GMAIL_REFRESH_TOKEN=…
   ```

   Also set `MAIL_FROM` to the sender name you want, for example `MAIL_FROM=On-It Palawan Travel and Tours <on.it.palawantravelandtours@gmail.com>`. With the Gmail API only the name part is used; the address is always `GMAIL_USER`.
4. **Remove `RESEND_API_KEY`** from Railway if it is there, because Resend wins over Gmail. Click **Deploy**.
5. In **Deployments → View logs** you should see `[mailer] Sending email through the Gmail API`. Make a test reservation and check that the email arrives.

**Keep the refresh token and client secret private.** Together they let someone send email as the agency. If they leak, go to **https://myaccount.google.com/permissions**, remove "On-It website" and repeat step 5.

## Option B: the agency's Gmail with an App Password (own computer only)

Gmail allows about 500 emails a day, which is plenty for a small agency. This uses SMTP, which Railway blocks: use Option A for the live website.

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
   MAIL_FROM="On-It Palawan Travel and Tours <the-agency-address@gmail.com>"
   ADMIN_NOTIFY_EMAILS=the-agency-address@gmail.com
   ```

   `ADMIN_NOTIFY_EMAILS` is who gets the "new reservation" alert. Separate several addresses with commas.

5. Restart the backend. You should see `[mailer] Sending email through SMTP (smtp.gmail.com)`.
6. Send a test: in `backend/`, run `node scripts/test-email.js your-own@email.com`. Check the inbox, and the spam folder the first time.

Never commit `backend/.env` or share the App Password. If it leaks, delete it on the App passwords page and create a new one.

## Option C: Resend, once the agency has its own domain

Sending services deliver more reliably and land in spam less often once the agency has its own domain. Set `RESEND_API_KEY` and a `MAIL_FROM` address on your verified domain. `DEPLOY_RAILWAY.md`, step 2, shows how.

## Troubleshooting

| Message | Fix |
|---|---|
| `SMTP login FAILED (EAUTH)` | Use the App Password, not the normal password. `SMTP_USER` must be the full address. |
| `ETIMEDOUT` / `ECONNECTION` | The network or antivirus may block the port. Try `SMTP_PORT=587` with `SMTP_SECURE=false`. |
| Test email arrives in spam | Mark it "Not spam" once. With the agency's own domain, Option C lands in spam less often. |
| `Google refused the Gmail sign-in (invalid_grant)` | The website's access was removed or expired. Check the app is **In production** (Option A, step 3), then run `node scripts/gmail-setup.js` again and update `GMAIL_REFRESH_TOKEN` on Railway. Changing the Gmail password can also cause this. |
| `Google refused the Gmail sign-in (invalid_client)` | `GMAIL_CLIENT_ID` or `GMAIL_CLIENT_SECRET` is wrong or has extra spaces. Copy them again from Google Cloud → Clients. |
| `Gmail refused the email (403)` | The Gmail API isn't enabled in the project (Option A, step 2), or you signed in with a different Gmail than `GMAIL_USER`. |
| `gmail-setup.js` says no refresh token was returned | Remove "On-It website" at https://myaccount.google.com/permissions and run the setup again. |
