# On-It Palawan: API (backend)

Express 5 + Prisma 6 + MySQL 8. The architecture, rules and full endpoint list are in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).

## First-time setup

```bash
cd backend
cp .env.example .env        # then fill in DATABASE_URL, JWT_SECRET, TEST_DATABASE_URL
npm install
npx prisma migrate deploy   # creates/updates the tables
npm run db:seed             # agency, Underground River tour, 30 days of departures, admin account
```

The seed prints the admin login once. Set `SEED_ADMIN_PASSWORD` in `.env` before seeding to choose it yourself.

## Everyday commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API on http://localhost:5000 and restarts it when files change |
| `npm test` | Runs the full automated test suite (78 tests) against a **separate** test database |
| `npm run db:seed` | Re-runs the seed safely (doesn't overwrite admin edits) |
| `npm run db:seed -- --reset-settings` | Resets Website Settings to the defaults in `prisma/seed.js` |
| `npx prisma migrate dev --name <change>` | After editing `schema.prisma`: creates and applies a new migration |
| `npx prisma studio` | Opens a database browser at http://localhost:5555 |

## Tests

`npm test` uses `TEST_DATABASE_URL`. It **drops and rebuilds** that database on every run, so it must be a separate database whose name contains `test` (the runner refuses otherwise). Real emails are never sent during tests.

The suite covers:
- Login security: cookies, logout revocation, suspended users, password reset.
- Role checks on every admin area.
- Overbooking: simultaneous bookings competing for the last seats.
- Duplicate submissions and guest tracking tokens.
- The cancellation policy.
- Manual payments: partial payments, refunds, voids and simultaneous entries.
- Schedule capacity rules.
- Reports and exports (CSV, Excel, PDF), plus the audit log.

## Optional services

| Service | Needed for | Without it |
|---|---|---|
| Cloudinary (`CLOUDINARY_*`) | Uploading destination, tour and site images | Image uploads return a clear 503 error; everything else works |
| SMTP (`SMTP_HOST` + `SMTP_USER`) | Sending emails | Emails are logged to the console instead of sent |

## Forgot the admin password?

Until email sending (SMTP) is set up, "Forgot password" cannot deliver its link. From this folder:

```
npm run set-password -- on.it.palawan.travelanstours@gmail.com
```

It asks for the new password twice (hidden), checks the rules (8+ characters with a letter and a
number), saves only its hash and logs that account out everywhere. Works for STAFF accounts too.
