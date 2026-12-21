# Hosting on Hostinger web hosting (Node.js Web Apps)

For a Hostinger **web hosting** plan that includes Node.js Web Apps (no VPS). The project is one
Node.js app: Express serves both the API (`/api`) and the built React website.

## App settings in hPanel

| Setting | Value |
|---|---|
| Source | GitHub repository, branch `main` |
| Root folder | the project folder (where `package.json` and `start.js` are) |
| Node.js version | **22.x** |
| Build command | `npm run build` |
| Entry file | `start.js` |

`start.js` updates the database tables (`prisma migrate deploy`), fills a brand-new database with
the starting tours and the admin account (`backend/scripts/first-run.js`), then starts the server.

## Environment variables

The same as on Railway (see `DEPLOY_RAILWAY.md`), with the Hostinger database details in
`DATABASE_URL`, plus:

- `NODE_ENV=production`, `CLIENT_URL=https://on-itpalawan.com`
- `CRON_SECRET`: 32+ random characters. Make one with
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

## Cron job (keeps the timed jobs on time)

Web hosting may pause the app when nobody visits. The server's timed jobs (reminder emails every
30 minutes, daily-tour departures, privacy and storage clean-up) then wait until the next visit.
A cron job fixes this: it wakes the app and runs whatever is due.

hPanel → Advanced → **Cron Jobs** → Custom, every 15 minutes (`*/15 * * * *`):

```
curl -fsS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://on-itpalawan.com/api/cron/run
```

A reply such as `{"success":true,"data":{"ran":["reminders"], ...}}` means it worked. Calling more
often is harmless: each job only runs once its interval has passed. Without the right secret the
address answers 401, and with `CRON_SECRET` unset it does not exist (404).
