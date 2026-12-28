# Going live: checklist

**To put the site online, follow [DEPLOY_HOSTINGER_VPS.md](DEPLOY_HOSTINGER_VPS.md)** (your own server; Gmail works for emails) **or [DEPLOY_RAILWAY.md](DEPLOY_RAILWAY.md)** (managed hosting; emails through Resend). This page lists what to set up before and soon after.

What to do before (and soon after) putting the website online. Each item says why it matters.

## 1. Photos: switch to Cloudinary (required)

On your computer, uploaded photos are saved in `backend/uploads/`. On hosting such as Railway, that folder is **wiped on every redeploy or restart**, so photos would disappear. In production the server refuses local uploads for this reason.

1. Create a free account at cloudinary.com.
2. In the Cloudinary dashboard, copy **Cloud name**, **API key** and **API secret**.
3. Set them as environment variables on the hosting service (not in Git):
   ```
   CLOUDINARY_CLOUD_NAME=...
   CLOUDINARY_API_KEY=...
   CLOUDINARY_API_SECRET=...
   ```
4. Upload the tour, destination and site photos again from the admin. Photos uploaded locally are not moved automatically.

## 2. Database backups (required)

The database holds every reservation and payment. Back it up regularly.

- **On your computer:** `cd backend` then `npm run backup`. It writes `backend/backups/travel-<date>_<time>.sql` and keeps the newest 14. To save to another folder (an external drive or a Google Drive folder): `npm run backup -- "D:\Backups\travel"`.
  - It needs MySQL's own `mysqldump`. `backend/.env` has `MYSQLDUMP_PATH` set to the MySQL 8.3 one. (XAMPP's `mysqldump` cannot log in to MySQL 8.)
  - To run it every day automatically: Windows **Task Scheduler** → Create Basic Task → Daily → Start a program: `npm`, arguments `run backup`, start in `C:\Users\Admin\Desktop\travel-tours-system\backend`.
- **On the hosting service:** turn on the provider's automatic MySQL backups (Railway: the database service's **Backups** tab), and download a copy now and then.
- **Restore:** `mysql -u USER -p DATABASE < travel-<date>.sql`. Try a restore once into a test database so you know it works.
- Backup files contain customer data: keep them private. The `backups/` folder is excluded from Git.

## 3. Email (required)

Online on Railway, email goes through **Resend** (`RESEND_API_KEY`), because Railway's Hobby plan blocks Gmail's sending ports. See step 2 of [DEPLOY_RAILWAY.md](DEPLOY_RAILWAY.md). On your own computer Gmail works: see [EMAIL_SETUP.md](EMAIL_SETUP.md). Set `ADMIN_NOTIFY_EMAILS` so the office gets new reservations, inquiries and "I've paid" notes by email.

## 4. Reminder emails (on by default)

The server sends:
- a **trip reminder** the day before each confirmed tour (pick-up time, meeting place, what is still to pay), and
- one **payment reminder** up to 3 days before a confirmed tour that still has a balance (skipped when the customer already said "I've paid").

They run inside the backend every 30 minutes, so the backend must be running. To turn them off, set `REMINDERS_ENABLED=false`.

## 5. Spam protection (already on)

- Reservations, trips, the contact form and "find my reservation" are **rate-limited** per IP address.
- The reservation, trip and contact forms have a **hidden field** that people never see; submissions that fill it in (bots) are refused.
- If spam still gets through later, the next step is a CAPTCHA (e.g. Cloudflare Turnstile) on the forms.

## 6. Privacy and legal (Data Privacy Act, Internet Transactions Act)

Built in:
- **Privacy Policy** (`/privacy`) and **Terms of Booking** (`/terms`), linked in the footer, the booking forms and the Contact page. Until you write your own in **Settings → Legal & privacy**, a draft is shown that matches how this website works, filled in with your business details. **Have a Philippine lawyer read both before going live.**
- Customers must tick "I agree to the Terms of Booking … and the Privacy Policy" to reserve. The date they agreed is saved and shown on the reservation.
- **Erase a customer on request:** Customers → open the customer → **Erase personal details** (admins only). Their name, email, phone, meeting places, notes, travelers and messages are erased; amounts and payments stay for your books. Refused while they still have a pending or upcoming reservation.
- **Automatic erasure:** every day the server erases the personal details of reservations whose tour was longer ago than the period set in Settings (default 5 years), and of messages older than that. Set `RETENTION_ENABLED=false` to turn it off.

You still need to:
- Fill in **Settings → Legal & privacy**: registered business name, DTI/SEC number, DOT accreditation number, privacy contact email. They appear at the bottom of every page.
- Register the business (DTI or SEC, mayor's permit, BIR) and apply for **DOT accreditation**.
- Check with the National Privacy Commission whether you must register or file a sworn declaration (mandatory registration is for 250+ employees), and name a person in charge of privacy.
- Use only photos you took or have permission to use.
- Have travel or accident insurance for your tours.
- Backups contain customer data: keep them private, and delete old ones (the backup script keeps only the newest 14).

## 7. Settings to fill in from the admin

- **Settings → Business:** company email (check the spelling), phone, address; **Prices in other currencies** (e.g. USD and EUR rates) so foreign visitors see an estimate.
- **Settings → Social:** Messenger link, WhatsApp and Viber numbers. They appear in the floating **Chat with us** button on every page.
- **Settings → Payments:** the Wise payment link and your GCash / bank details.
- **Each tour:** pick-up details, **What to bring** and **FAQs**.
