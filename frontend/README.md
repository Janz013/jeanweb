# On-It Palawan: frontend

React 19 + Vite + Tailwind CSS v4 website for On-It Palawan Travel and Tours Services.
It talks to the Express API in `../backend` (see `../backend/README.md`).

## Run

```bash
npm install
npm run dev        # http://localhost:5173  (requests to /api are proxied to http://localhost:5000)
```

Start the backend first (`cd ../backend && npm run dev`), otherwise pages show a "Network Error" message with a retry button.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Run the Vitest + Testing Library tests once |
| `npm run test:watch` | Re-run tests on save |
| `npm run lint` | ESLint |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |

## Configuration

Copy `.env.example` to `.env` only if you need to change something:

- `VITE_API_BASE_URL`: the API base URL when the frontend and API are on different domains,
  for example `https://api.example.com/api`. Defaults to `/api`.
- `VITE_API_PROXY_TARGET` (dev only): where `/api` is proxied. Defaults to `http://localhost:5000`.
  Use it when port 5000 is taken by another app, e.g. start the API with `PORT=5050` and set
  `VITE_API_PROXY_TARGET=http://localhost:5050`.

## Structure

```
src/
  App.jsx                 routes
  main.jsx                router + site settings provider
  lib/                    api client, formatting (₱, dates), tour filter helpers
  hooks/                  useApi (GET with loading/error), usePageTitle
  context/                public website settings; AuthProvider (who is logged in)
  components/
    ui/                   buttons, headings, loading/empty/error states, Scenery placeholder art
    layout/               Navbar, Footer, SiteLayout
    catalogue/            TourCard, DestinationCard, ReviewCard
    auth/                 RequireAuth / GuestOnly route guards, auth page layout
  pages/public/           Home, About, Tours, TourDetail, Destinations, DestinationDetail, Gallery, Contact
  pages/booking/          Reservation wizard, tracking page (view, cancel, review), find my reservation
  pages/auth/             Staff login, ForgotPassword, ResetPassword
  pages/admin/            Staff dashboard: overview, reservations, payments, schedules, catalogue, customers,
                          gallery, reviews, inquiries, reports / staff accounts / website settings
                          (ADMIN only), profile
  components/admin/       Admin layout (sidebar), tables, modals, toasts, image manager, chart
  test/                   test setup, fixtures and API mocks
```

Tour and destination images come from Cloudinary. Until photos are uploaded, an illustrated
Palawan scene in the brand colours is shown instead.

## Login sessions

Travelers never log in: they book without an account and return through the reference number +
the private link emailed to them. Only staff and admins log in, at `/admin/login` (linked
discreetly in the footer as "Staff login").

The API keeps the session in an httpOnly cookie; the browser never sees the token.
`AuthProvider` asks `GET /api/auth/me` who is logged in on page load, and treats any 401 from
the API as "logged out" (expired session, password changed elsewhere, account deactivated).
After login, staff go to `?next=` (only paths on this site are accepted), otherwise to `/admin`.

## Reservations (no account)

- `/book/:slug?schedule=ID`: date, travelers, contact, traveler details, review. Progress is kept in
  `sessionStorage` for this tab only, so a refresh does not lose it; it is cleared after sending.
- Each attempt carries an `Idempotency-Key`. If the response is lost and the traveler presses Send
  again, the API returns the same reservation instead of booking twice.
- After sending, the traveler lands on `/bookings/track/:ref`. The private token from the emailed
  link (`?t=`) is kept in `sessionStorage` and removed from the address bar.
- `/bookings/track`: enter reference + email to get a new link (the answer is the same whether or not
  they match).

## Staff dashboard

- `/admin/*` has its own layout and is loaded only when a staff member opens it.
- ADMIN and STAFF share reservations, schedules, catalogue, customers, gallery and reviews.
  Staff accounts, website settings and reports are ADMIN only: hidden from STAFF in the menu,
  redirected in the browser, and refused by the API (403) regardless of the UI.
- Photo uploads need Cloudinary configured in `backend/.env`; without it the upload shows an error
  and nothing else is affected.
- Payments: there is no online payment. Staff record money received outside the website (cash,
  GCash, Maya, bank) on the reservation page: **Record payment** / **Record refund**, **Edit**.
  Wrong entries are never deleted: an ADMIN voids them with a reason, and they stay visible.
  `/admin/payments` lists every entry with totals, and a **Balances due** tab.
- Inquiries (`/admin/inquiries`): contact-form messages. Reply by email from the page (needs SMTP in
  `backend/.env`; without it the reply is saved and the email only logged), assign, resolve, archive.
- Reports (`/admin/reports`, ADMIN): preview on screen, download as CSV, Excel or PDF.
- The bell in the top bar shows new reservations, cancellations, inquiries and reviews to approve;
  it checks every minute while the tab is open.
