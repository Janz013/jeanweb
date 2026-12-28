# Putting the website online with a Hostinger VPS

A step-by-step guide for someone who has never used a server. Plan for an afternoon. Do one part at a time, and check the **✅ You should see** line before moving on.

**What a VPS is:** a computer in Hostinger's data centre that is always on and that you control by typing commands. It runs your website, the MySQL database and the email reminders, all on one machine.

**What you will set up:**

```
Visitor ──https──▶ nginx (web server, handles the padlock/SSL)
                     │
                     ▼
               Node server (port 5000): website pages + /api
                     │
                     ▼
               MySQL database
```

| You need | Where | Cost |
|---|---|---|
| VPS **KVM 1** (1 CPU, 4 GB memory) is enough | Hostinger | about $6–12 / month (renewal costs more) |
| A domain, e.g. youragency.com | Hostinger or any registrar | about ₱600–1,500 / year |
| Cloudinary keys (photos) | cloudinary.com, free | free |
| Your Gmail App Password (emails) | the one in your `backend\.env` | free |

Keep a private text file open to write down the passwords you create. Never put it on GitHub.

---

## How to type commands (read this first)

- You type commands into a **terminal**, a black window with text. Hostinger has one inside your browser (see Part 2).
- **Copy a command from this guide and paste it in.** In the browser terminal, paste with **Ctrl+Shift+V** or right-click → Paste. Then press **Enter**.
- Words in CAPITALS such as `YOURDOMAIN.COM` are placeholders: replace them with your own value before pressing Enter.
- When you type a password in a terminal, **nothing appears on the screen**, not even dots. That is normal. Type it and press Enter.
- If a command asks `Do you want to continue? [Y/n]`, type `y` and press Enter.
- **If you see an error, stop.** Copy the last 20 lines and ask for help. Don't try random fixes.

---

## Part 1: Buy the VPS and set up your domain

1. In Hostinger, buy **VPS → KVM 1** (or KVM 2 if you want more room).
2. During setup:
   - **Location:** pick the one closest to the Philippines (for example Malaysia or Singapore if offered).
   - **Operating system:** choose **Plain OS → Ubuntu 24.04**. Do **not** pick a control panel or an app template.
   - **Root password:** make a long, strong password and write it down. "root" is the server's main administrator account.
3. Wait until hPanel shows the VPS as **Running**, then copy its **IP address** (four numbers such as `123.45.67.89`).
4. Point your domain at the VPS. In hPanel → **Domains** → your domain → **DNS / Nameservers** (or at your other registrar), make sure these two records exist, editing them if they are already there:

   | Type | Name | Points to |
   |---|---|---|
   | A | `@` | YOUR VPS IP |
   | A | `www` | YOUR VPS IP |

   Delete any other `A` or `CNAME` record for `@` or `www`. DNS can take from a few minutes to a few hours to update. Carry on meanwhile.

✅ **You should see:** the VPS running in hPanel, and the two DNS records saved.

## Part 2: Open the terminal

In hPanel → **VPS** → your server → click **Browser terminal**. A black window opens, logged in as `root`.

*(You can also use PowerShell on your computer: `ssh root@YOUR_VPS_IP`. Type `yes` the first time, then the root password.)*

✅ **You should see** a line ending in `root@…:~#`. The `#` means you are the administrator.

## Part 3: Update the server and install the software

Paste these one block at a time. Each block can take a minute or two.

**3.1: Update everything already on the server:**
```bash
apt update && apt upgrade -y
```
If a pink or purple screen asks about restarting services or keeping a file, press **Enter** to accept the default.

**3.2: Set the server's clock to Philippine time:**
```bash
timedatectl set-timezone Asia/Manila
```

**3.3: Install Node.js 22, MySQL, nginx, the SSL tool, git and a login-attack blocker:**
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs mysql-server nginx certbot python3-certbot-nginx git fail2ban
npm install -g pm2
```

**3.4: Check the versions:**
```bash
node -v && mysql --version && nginx -v
```
✅ **You should see** something like `v22.x.x`, `mysql Ver 8.0…`, `nginx version: nginx/1.24…`.

**3.5: Turn on the firewall.** This blocks everything except logging in (SSH) and the website:
```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
ufw status
```
✅ **You should see** `Status: active` with `OpenSSH` and `Nginx Full` listed as `ALLOW`.

> If hPanel also has a **Firewall** section for your VPS, make sure ports **22, 80 and 443** are allowed there too (or that no hPanel firewall is active).

## Part 4: Create the database

**4.1: Make a strong database password**, and copy it into your text file:
```bash
openssl rand -hex 16
```

**4.2: Open MySQL:**
```bash
mysql
```
✅ The prompt changes to `mysql>`.

**4.3:** Paste the following, after replacing `DB_PASSWORD` with the password from 4.1 (keep the quotes):
```sql
CREATE DATABASE travel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'travel'@'localhost' IDENTIFIED BY 'DB_PASSWORD';
GRANT ALL PRIVILEGES ON travel.* TO 'travel'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```
✅ **You should see** `Query OK` several times, then `Bye`.

The database only accepts connections from inside the server. Nobody on the internet can reach it.

## Part 5: Create a user for the website

Running the website as `root` is risky. Create a normal user called `travel` that owns and runs the website:

```bash
adduser --disabled-password --gecos "" travel
mkdir -p /var/www/travel && chown travel:travel /var/www/travel
```

From now on, **some commands run as `travel`** and some as `root`. Switch to `travel` with:
```bash
su - travel
```
✅ The prompt now ends in `travel@…:~$` (a `$` instead of `#`). Type `exit` to go back to root.

## Part 6: Download the website code (as `travel`)

Make sure you are `travel` (prompt ends with `$`), then:
```bash
git clone https://github.com/Janz013/jeanweb.git /var/www/travel
cd /var/www/travel
```
- If the repository is **private**, git asks for a username and password. Enter your GitHub username, and for the password a **personal access token**:
  1. On GitHub: Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
  2. Give it access to the `jeanweb` repository only, with **Contents: Read-only**.
  3. Paste the token as the password.
- So you don't have to type it again on every update:
  ```bash
  git config --global credential.helper store
  ```
  The next `git pull` will ask once and then remember it.

✅ **You should see** `Cloning into '/var/www/travel'… done.`, and `ls` shows `backend  deploy  docs  frontend  package.json`.

## Part 7: Write the settings file (as `travel`)

**7.1: Make a secret for staff logins.** Copy the output into your text file:
```bash
openssl rand -hex 32
```

**7.2: Open a new settings file** in the simple text editor `nano`:
```bash
nano /var/www/travel/backend/.env
```

**7.3:** Paste the following, then replace every `…` and `YOURDOMAIN.COM`. Move around with the arrow keys; the mouse does not work in nano.

```
NODE_ENV=production
PORT=5000
APP_TIMEZONE=Asia/Manila
CLIENT_URL=https://www.YOURDOMAIN.COM
CLIENT_URLS=https://www.YOURDOMAIN.COM,https://YOURDOMAIN.COM

DATABASE_URL=mysql://travel:DB_PASSWORD@localhost:3306/travel
JWT_SECRET=…the secret from 7.1…

CLOUDINARY_CLOUD_NAME=…
CLOUDINARY_API_KEY=…
CLOUDINARY_API_SECRET=…

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=…your Gmail address…
SMTP_PASS=…your 16-letter Gmail App Password…
MAIL_FROM=Travel and Tours <…your Gmail address…>
ADMIN_NOTIFY_EMAILS=…office email(s), separated by commas…

SEED_ADMIN_EMAIL=…your admin login email…
SEED_ADMIN_PASSWORD=…a strong password, 12+ characters…
```

- Copy the SMTP values from your computer's `backend\.env` if they already work there.
- `SEED_ADMIN_…` creates the first admin account on the first start. Leave both lines out if you copy your local database in Part 8.

**7.4: Save and close:** press **Ctrl+O**, then **Enter** (save), then **Ctrl+X** (exit).

**7.5: Make the file readable only by `travel`:**
```bash
chmod 600 /var/www/travel/backend/.env
```

## Part 8 (optional): Copy the tours you already set up on your computer

Skip this to start fresh with the sample tours.

1. **On your computer** (PowerShell, not the server):
   ```powershell
   cd C:\Users\Admin\Desktop\travel-tours-system\backend
   npm run backup
   scp backups\travel-2026-12-20_0930.sql root@YOUR_VPS_IP:/tmp/travel.sql
   ```
   Use the real file name that `npm run backup` printed. `scp` copies the file to the server and asks for the root password.
2. **On the server, as root** (type `exit` if you are `travel`), replacing `DB_PASSWORD`:
   ```bash
   mysql -u travel -p'DB_PASSWORD' travel < /tmp/travel.sql && rm /tmp/travel.sql
   ```
3. Good to know:
   - Test reservations come along. You can cancel them in the admin.
   - **Photos uploaded on your computer do not come along.** Upload them again in the admin after going live, and they will go to Cloudinary.
   - You log in with the same staff email and password as on your computer.
   - Remove the `SEED_ADMIN_…` lines from `.env` if you added them.

## Part 9: Build and start the website (as `travel`)

```bash
su - travel
cd /var/www/travel
npm run build
```
This installs everything and builds the website. It takes 2–5 minutes.
✅ **You should see** `✓ built in …` and, at the end, `Generated Prisma Client`.

Start it, and keep it running forever, even after crashes:
```bash
pm2 start npm --name travel -- start
sleep 10
pm2 logs travel --lines 30 --nostream
```
✅ **You should see** these in the logs:
- `All migrations have been successfully applied`
- when starting fresh, `[first-run] Done. Log in at /admin/login as …`
- `[mailer] Sending email through SMTP (smtp.gmail.com)`
- `API listening on http://localhost:5000 (production)`

Make it start again automatically after the server reboots:
```bash
pm2 save
pm2 startup systemd -u travel --hp /home/travel
```
The last command prints a line starting with `sudo env PATH=…`. **Copy that whole line.** Type `exit` to become root, paste the line, and press Enter. Then `su - travel` to come back.

**When starting fresh:** remove the admin password from the settings, then restart:
```bash
nano /var/www/travel/backend/.env     # delete the SEED_ADMIN_PASSWORD line, Ctrl+O, Enter, Ctrl+X
pm2 restart travel
```

## Part 10: Connect the domain and turn on HTTPS (as root)

Type `exit` to become root (prompt ends with `#`).

**10.1: Install the web server settings,** putting your domain in place of `youragency.com` (both places, without `www.` or `https://`):
```bash
cp /var/www/travel/deploy/nginx-travel.conf /etc/nginx/sites-available/travel
sed -i 's/YOURDOMAIN.COM/youragency.com/g' /etc/nginx/sites-available/travel
ln -sf /etc/nginx/sites-available/travel /etc/nginx/sites-enabled/travel
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```
✅ **You should see** `syntax is ok` and `test is successful`. Opening `http://YOURDOMAIN.COM` now shows the website, without the padlock yet.

**10.2: Turn on HTTPS** (the padlock, free, renews itself):
```bash
certbot --nginx -d youragency.com -d www.youragency.com
```
Enter your email, agree to the terms (`y`), and answer the newsletter question either way. If it asks about redirecting, choose to **redirect** HTTP to HTTPS.
✅ **You should see** `Successfully deployed certificate`. If it fails with a DNS error, the domain doesn't point to the VPS yet: wait an hour and try again.

**10.3: Check automatic renewal:**
```bash
certbot renew --dry-run
```
✅ `Congratulations, all simulated renewals succeeded`.

## Part 11: Daily backups (as `travel`)

```bash
su - travel
mkdir -p ~/backups
(crontab -l 2>/dev/null; echo "30 2 * * * cd /var/www/travel/backend && npm run backup -- /home/travel/backups >> /home/travel/backups/backup.log 2>&1") | crontab -
crontab -l
```
This makes a backup every day at 2:30 AM and keeps the newest 14. Test it once now:
```bash
cd /var/www/travel/backend && npm run backup -- /home/travel/backups && ls -lh ~/backups
```
✅ **You should see** a file `travel-…sql` of a few hundred KB.

**Also keep copies off the server.** Every week or so, from PowerShell on your computer:
```powershell
scp root@YOUR_VPS_IP:/home/travel/backups/*.sql D:\Backups\travel\
```
Also turn on Hostinger's own backups: in hPanel, open your VPS and look for **Backups** or **Snapshots**. Weekly backups are included, and you can take a manual snapshot before big changes.

## Part 12: Test everything once

- [ ] `https://www.YOURDOMAIN.COM` opens with a padlock, and `http://…` switches to `https://` by itself.
- [ ] Log in at `/admin/login`.
- [ ] Make a reservation with your own email. You receive the email, and the office receives "new reservation".
- [ ] Confirm it in the admin. The confirmation email's link opens the reservation.
- [ ] Upload a photo to a tour. Its address starts with `https://res.cloudinary.com`.
- [ ] Send a message from the Contact page.
- [ ] Fill in **Settings** (business details, payments, social, Legal & privacy). See `GO_LIVE.md`.
- [ ] Cancel the test reservation.

## Updating the website later

After you push changes to GitHub from your computer, open the terminal and run:
```bash
su - travel
bash /var/www/travel/deploy/update.sh
```
It downloads the new code, builds, restarts, and shows the last log lines. Database changes are applied automatically during the restart.

## Looking after the server

| How often | What | Command (as root unless noted) |
|---|---|---|
| Monthly | Install security updates | `apt update && apt upgrade -y`, then `reboot` if it says a restart is required |
| Weekly | Copy backups to your computer | `scp` command in Part 11 |
| When something seems wrong | See the website's logs | `su - travel` then `pm2 logs travel --lines 100` |
| When something seems wrong | Is it running? | `su - travel` then `pm2 status` (should say `online`) |
| Rarely | Restart the website | `su - travel` then `pm2 restart travel` |

Ubuntu installs most security updates by itself, and fail2ban blocks addresses that keep guessing passwords.

## If something goes wrong

| What you see | What to do |
|---|---|
| **502 Bad Gateway** | The Node server isn't running. Run `su - travel`, then `pm2 status` and `pm2 logs travel --lines 50`. |
| Logs say `DATABASE_URL is required` or `Access denied for user 'travel'` | Check `DATABASE_URL` in `.env`: the password must match Part 4. |
| Logs say `JWT_SECRET must be at least 32 characters` | Make a new one with `openssl rand -hex 32` and paste it into `.env`. |
| `[mailer] SMTP login FAILED` | Check `SMTP_USER` and `SMTP_PASS` (the 16-letter App Password). Test with `cd /var/www/travel/backend && node scripts/test-email.js you@example.com`. |
| Photos won't upload | Check the three `CLOUDINARY_…` lines in `.env`, then `pm2 restart travel`. |
| Logged out right after logging in | Use `https://` and check that `CLIENT_URL` matches the address in the browser. |
| The site doesn't open at all | Check DNS (Part 1) and the firewall (`ufw status`), and whether the hPanel firewall allows 80 and 443. |
| After changing `.env` nothing changes | Run `pm2 restart travel` (as `travel`). |

## What the project does on the server (for developers)

- `npm run build` (project folder): `npm ci` in backend and frontend (including dev tools), `vite build` into `frontend/dist`, `prisma generate`.
- `npm start` (run by pm2 as `travel`): `node start.js`, which runs `prisma migrate deploy`, then `backend/scripts/first-run.js` (seeds only when the database has no accounts), then `node server.js`.
- In production, Express serves `frontend/dist` for every address that isn't `/api`. nginx only terminates HTTPS and passes every request to port 5000. `trust proxy` is 1 (one proxy).
- The backend always reads `backend/.env`, whichever folder it was started from.
- Reminder emails and the daily privacy clean-up run inside the Node process.
