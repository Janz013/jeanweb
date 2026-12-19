# Travel and Tours Booking System

A website for a tour agency: tour packages, destinations, gallery and online reservations, plus a staff
dashboard for reservations, schedules, payments (recorded by hand, no online card payments), reports and
website settings.

- **Frontend:** React 19 + Vite + Tailwind CSS (`frontend/`)
- **Backend:** Node.js + Express + Prisma + MySQL (`backend/`)
- **Guides:** `docs/` (start with `docs/GO_LIVE.md`, then `docs/DEPLOY_RAILWAY.md` or `docs/DEPLOY_HOSTINGER_VPS.md`)

## Setting it up for a new agency

The system ships without any agency's name or logo. After it is running and you have logged in at
`/admin/login`, go to **Website settings**:

1. **Business:** business name, short name (used in tight spots, such as the staff sidebar), email,
   phone, address, opening hours. Then upload the **Logo**: a wide one for the top bar and a square one.
2. **Payments:** how guests pay you (GCash, bank, Wise link and so on).
3. **Cancellation**, **Social**, **About**: your policies, social links and story.
4. **Home page:** the heading text and the **Background photos**. Until you upload your own, built-in
   Palawan photos are shown (free Unsplash photos; credits in `frontend/src/lib/heroPhotos.js`).
5. **Legal & privacy:** your registration numbers, then review the Privacy Policy and Terms of Booking
   (start from the draft and have them checked by a lawyer).

Then replace the sample tours, destinations and departures under **Tour packages** and **Schedules**.

Two things are set in files rather than in Settings:

- **Colours:** `frontend/src/index.css` (the `brand`, `sea` and `accent` colour scales).
- **Browser tab title and search description before the page loads:** `frontend/index.html`.

## Running it on your computer

```bash
cd backend
cp .env.example .env        # then fill in DATABASE_URL, JWT secrets and the others
npm install
npx prisma migrate deploy
npm run seed                # sample tours and the first admin account
npm run dev                 # API on http://localhost:5000

cd ../frontend
npm install
npm run dev                 # website on http://localhost:5173
```

Tests: `npm test` in `backend/` (needs `TEST_DATABASE_URL`) and `npx vitest run` in `frontend/`.
