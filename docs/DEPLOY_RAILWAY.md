# Putting the website online with Railway

A step-by-step guide for a first website. It takes about 1–2 hours, mostly waiting for things to verify.

**What you get:** the whole website (public pages, booking, staff admin, emails, reminders) running at your own address, for example `https://www.onitpalawan.com`. Every time you push a change to GitHub, Railway updates the live site by itself.

**How it fits together:** one Railway *service* runs the website and API together, and one Railway *MySQL database* holds the data. Photos go to Cloudinary. Emails go out through Resend, or through the agency's Gmail if you don't have a domain yet.

| What | Used for | Cost |
|---|---|---|
| Railway (Hobby plan) | Runs the website and database | about $5–10 / month |
| A domain name | Your address, e.g. onitpalawan.com | about ₱600–1,500 / year |
| Resend | Sends the booking emails | free up to 100 emails a day |
| Cloudinary | Stores the photos | free at your size |

> **No domain yet?** Skip steps 1, 2 and 8, and send emails from the agency's Gmail with the Gmail API instead: follow **Option A in `EMAIL_SETUP.md`**, and in step 6 use the four `GMAIL_…` variables instead of `RESEND_API_KEY`. (The usual Gmail App Password doesn't work on Railway, because Railway's Hobby plan blocks the ports it uses. The Gmail API uses a normal web connection, like Resend.)

Keep a text file open while you work, to paste the keys and passwords you collect. **Never put that file on GitHub**, and delete it when you are done.

---

## Step 1: Buy your domain

1. Buy a domain from a registrar such as Namecheap, Porkbun, Cloudflare or Hostinger, for example `onitpalawan.com`.
2. Find where the registrar lets you edit **DNS records** (often "Advanced DNS" or "DNS settings"). You will add records there in steps 2 and 8.

## Step 2: Set up Resend (emails)

1. Sign up at **resend.com**.
2. Go to **Domains → Add domain** and enter your domain. Resend recommends a sub-domain such as `mail.onitpalawan.com`, but your main domain works too.
3. Resend shows a few DNS records (TXT, MX and so on). Add each one at your registrar exactly as shown.
4. Wait until Resend shows the domain as **Verified**. This can take from a few minutes to a few hours.
5. Go to **API Keys → Create API key**, with "Sending access". Copy the key (it starts with `re_`) into your text file. It is shown only once.

Write down the "from" address you will use, for example `On-It Palawan Travel and Tours <bookings@onitpalawan.com>`. The part after `@` must be the domain you verified.

## Step 3: Get your Cloudinary keys (photos)

1. Sign up at **cloudinary.com** (free).
2. On the dashboard, copy the **Cloud name**, **API Key** and **API Secret** into your text file.

## Step 4: Create the Railway project

1. Go to **railway.com** and sign in **with GitHub** (use the account that owns the `Onit` repository).
2. Choose the **Hobby** plan.
3. Click **New Project → Deploy from GitHub repo**, and pick **Onit**. If it isn't listed, click "Configure GitHub App" and give Railway access to that repository.
4. Railway starts building straight away. **The first deploy fails, which is expected**: there is no database yet. Carry on.
5. In the same project, click **+ New** (or **Create**) → **Database** → **MySQL**. A second box called **MySQL** appears.

You now have two boxes: the website (named after the repository) and **MySQL**.

## Step 5 (optional): Copy the tours you already set up on your computer

Skip this step to start fresh with the sample tours. You then add your own tours in the admin after going live.

To bring over the tours, photos text, settings and staff accounts you already created locally:

1. On your computer, make a backup:
   ```
   cd C:\Users\Admin\Desktop\onit\backend
   npm run backup
   ```
   It saves a file such as `backend\backups\onit-2026-12-20_0930.sql`.
2. In Railway, click the **MySQL** box → **Variables**, and copy `MYSQL_PUBLIC_URL`. It looks like `mysql://root:PASSWORD@HOST:PORT/railway`.
3. Load the backup into Railway, putting in the HOST, PORT and PASSWORD from that address:
   ```
   & "C:\Program Files\MySQL\MySQL Server 8.3\bin\mysql.exe" -h HOST -P PORT -u root -p railway
   ```
   Type the PASSWORD when asked. At the `mysql>` prompt, type the following (your file name, with forward slashes) and then `exit`:
   ```
   source C:/Users/Admin/Desktop/onit/backend/backups/onit-2026-12-20_0930.sql
   ```
4. Good to know:
   - Your test reservations come along too. You can cancel them in the admin.
   - **Photos uploaded on your computer do not come along.** They live in `backend\uploads`. Upload them again in the admin after going live, and they will go to Cloudinary.
   - You log in with the same staff email and password as on your computer.
   - In step 6, leave out `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

## Step 6: Fill in the website's variables

Click the **website** box → **Variables** → **Raw Editor**, paste the text below, replace every `…`, and save.

```
NODE_ENV=production
APP_TIMEZONE=Asia/Manila
DATABASE_URL=${{MySQL.MYSQL_URL}}
JWT_SECRET=…
CLOUDINARY_CLOUD_NAME=…
CLOUDINARY_API_KEY=…
CLOUDINARY_API_SECRET=…
RESEND_API_KEY=re_…
MAIL_FROM=On-It Palawan Travel and Tours <bookings@onitpalawan.com>
MAIL_REPLY_TO=on.it.palawantravelandtours@gmail.com
ADMIN_NOTIFY_EMAILS=on.it.palawantravelandtours@gmail.com
SEED_ADMIN_EMAIL=…
SEED_ADMIN_PASSWORD=…
```

What each one is:

- **`DATABASE_URL`**: type it exactly as shown. `${{MySQL.MYSQL_URL}}` tells Railway to use the MySQL box's address. If your database box has another name, use that name instead of `MySQL`.
- **`JWT_SECRET`**: a long random secret that protects staff logins. Make one on your computer and paste the result:
  ```
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  Use a new one here, not the one from your computer.
- **`MAIL_FROM`**: the "from" address from step 2. **`MAIL_REPLY_TO`**: where customers' replies go, for example the office Gmail.
- **`ADMIN_NOTIFY_EMAILS`**: who receives new reservations, messages and "I've paid" notes. Separate several addresses with commas.
- **`SEED_ADMIN_EMAIL`** and **`SEED_ADMIN_PASSWORD`** (only when starting fresh): the first admin account. Use a strong password of at least 12 characters. On the very first start the website creates this account and the sample tours. You delete the password variable afterwards (step 7).
- Do **not** add `PORT`. Railway sets it for you.

After saving, Railway asks to **Deploy** the changes. Click it.

## Step 7: Give the website an address and check it works

1. Website box → **Settings** → **Networking** → **Generate Domain**. You get an address such as `onit-production.up.railway.app`. The website uses it automatically until you add your own domain.
2. Website box → **Deployments** → click the latest one → **View logs**. In the build logs, the build runs the frontend build and `prisma generate`. In the deploy logs you should see:
   - `All migrations have been successfully applied`
   - when starting fresh, `[first-run] Done. Log in at /admin/login as …`
   - `[mailer] Sending email through Resend` (or `through the Gmail API`)
   - `API listening on … (production)`
3. Open the address. The home page should show your tours.
4. Go to `/admin/login` and log in.
5. **When starting fresh:** go back to **Variables**, delete `SEED_ADMIN_PASSWORD` and deploy. You can change your password in the admin by clicking your name at the bottom of the sidebar.

## Step 8: Use your own domain

1. Website box → **Settings** → **Networking** → **Custom Domain** → type `www.onitpalawan.com`.
2. Railway shows a DNS record to add, usually a **CNAME** for `www` pointing to something like `xxxx.up.railway.app`. Add it at your registrar.
3. At your registrar, also set the plain domain (`onitpalawan.com`) to **forward/redirect** to `https://www.onitpalawan.com`. Most registrars call this "URL redirect".
4. Wait until Railway shows the domain as active. HTTPS (the padlock) is set up automatically.
5. In **Variables**, add the following, then deploy:
   ```
   CLIENT_URL=https://www.onitpalawan.com
   CLIENT_URLS=https://www.onitpalawan.com,https://onitpalawan.com
   ```
   `CLIENT_URL` is the address used in the links inside emails.

## Step 9: Test everything once

- [ ] Make a reservation with your own email. You receive the "reservation received" email, and the office address gets the "new reservation" email.
- [ ] Confirm it in the admin. You receive the confirmation email, and its link opens your reservation.
- [ ] On the reservation page, click **I've paid**, then record the payment in the admin.
- [ ] Upload a photo to a tour. It should show, and its address should start with `https://res.cloudinary.com`.
- [ ] Send a message from the Contact page.
- [ ] Open the site on your phone.
- [ ] Fill in **Settings**: business details, payments (Wise link, GCash), social links, and **Legal & privacy** (see `GO_LIVE.md`).
- [ ] Cancel your test reservation in the admin.

If an email doesn't arrive, check the spam folder, then **Resend → Emails** (it shows every email and whether it was delivered) or, with Gmail, the agency Gmail's **Sent** folder, then the website's deploy logs.

## Updating the website later

Push your changes to GitHub (`git push`). Railway builds and switches to the new version by itself, usually within a few minutes. If a build fails, the old version keeps running, and the error is under **Deployments**.

## Backups

- Click the **MySQL** box and look for a **Backups** tab. If it is there, turn on daily backups.
- Also make your own copy now and then (for example weekly) from your computer:
  ```
  cd C:\Users\Admin\Desktop\onit\backend
  $env:DATABASE_URL = "PASTE MYSQL_PUBLIC_URL HERE"; npm run backup -- "D:\Backups\onit"; Remove-Item Env:DATABASE_URL
  ```
  Keep backups private: they contain customer details.

## Costs and limits

- Railway bills by usage. In **Workspace → Usage** you can see the cost so far and set a **usage limit**, so a mistake can never cost more than you choose.
- Resend's free plan sends up to 100 emails a day. Each reservation sends about 2–4 emails. If you get busier, Resend's paid plan is about $20/month.

## If something goes wrong

| What you see | What to do |
|---|---|
| Build failed | Deployments → the failed one → Build logs. Usually a typo in code that was pushed. Fix it and push again. |
| "Application failed to respond" | Deploy logs. `DATABASE_URL is required` or `JWT_SECRET must be at least 32 characters` means a variable is missing or too short. |
| Emails not sent | Deploy logs show `Resend refused the email (403)`: `MAIL_FROM` doesn't use your verified domain. `(401)`: the API key is wrong. `Google refused the Gmail sign-in`: see the troubleshooting table in `EMAIL_SETUP.md`. |
| Photos won't upload | Check the three `CLOUDINARY_…` variables. |
| Logged out right after logging in | Open the site with `https://`, and check `CLIENT_URL`. |
| `[first-run] The database is empty…` | Add `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (12+ characters) and deploy again. |

## What the project does on Railway (for developers)

- `package.json` in the project folder holds two scripts. Railway (Railpack) runs `npm run build` and then `npm start`.
  - **build:** installs backend and frontend packages (including dev tools), builds the React site into `frontend/dist`, and generates the Prisma client.
  - **start:** `node start.js`, which runs `prisma migrate deploy`, then `backend/scripts/first-run.js` (seeds only when the database has no accounts yet), then starts the Express server.
- In production, Express serves `frontend/dist` for every address that isn't `/api`, so the site and API share one address. Logins (cookies) therefore just work.
- `RAILWAY_PUBLIC_DOMAIN` is added to the allowed addresses automatically, and used for email links until `CLIENT_URL` is set.
- With `RESEND_API_KEY` set, email goes through Resend's HTTPS API. Otherwise, with the four `GMAIL_*` variables set, it goes through the Gmail API (HTTPS, OAuth refresh token, `gmail.send` scope only). SMTP is the last choice.
- Reminder emails, daily-tour departures and the daily privacy clean-up run inside the server (`backend/src/services/scheduledTasks.js`). Turn them off with `REMINDERS_ENABLED=false`, `DAILY_DEPARTURES_ENABLED=false` or `RETENTION_ENABLED=false`. Railway never pauses the server, so `CRON_SECRET` isn't needed there.
