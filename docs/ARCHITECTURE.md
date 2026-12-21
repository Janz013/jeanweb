# On-It Palawan Travel and Tours: Website with Online Reservations
## Architecture v2 (no online payments)

Status: **v2, replaces v1.** v1 assumed customers would upload payment proofs and a payment gateway would come later. v2 removes all online payment processing. Customers **reserve** online and **pay the agency directly**, and staff record those payments by hand.

Stack (unchanged): React + Vite, Tailwind CSS v4, Node.js + Express 5, MySQL 8, Prisma 6, JWT + bcrypt, Cloudinary, Nodemailer.

---

## 1. Scope

| In scope | Out of scope |
|---|---|
| Public site: Home, About, Destinations, Tour Packages, Tour Detail, Gallery, Contact | Online payment of any kind: gateways, card checkout, GCash/Maya APIs, webhooks |
| Reservations **without an account** (every traveler books as a guest) | Customer accounts: sign-up, customer login, "My bookings" (removed by client decision, see §11) |
| Reservation tracking (booking reference + secure emailed link) | Customer-uploaded payment proofs · automatic payment confirmation |
| Staff/admin login with forgot/reset password and profile | Multi-branch, supplier, or accounting modules |
| Admin dashboard: catalogue, schedules, reservations, customers, **manual payment records**, inquiries, gallery, settings, reports (PDF/Excel/CSV) | Fine-grained per-staff permission matrix (v1 `staff_permissions`, removed) |
| Email and in-app notifications, audit log | Newsletter (v1 `newsletter_subscribers`, removed) |

---

## 2. System architecture

```
┌───────────────────────────────────────────────┐
│ React SPA (Vite), one app, two areas           │
│  Public: / /about /destinations /tours         │
│          /tours/:slug /gallery /contact        │
│          /book/:slug  /bookings/track          │
│  Staff:  /admin/login /forgot-password         │
│          /reset-password                       │
│  Admin:  /admin/*   (lazy-loaded; ADMIN/STAFF)  │
└───────────────────────┬───────────────────────┘
                        │ HTTPS + JSON, httpOnly auth cookie
                        ▼
┌───────────────────────────────────────────────┐
│ Express 5 API  /api/*                          │
│ helmet → cors → rate-limit → cookies → json    │
│ routes → authenticate? → authorize(role)       │
│        → validate → controller → service       │
│        → Prisma ($transaction where needed)    │
│ errorHandler · activityLog · notifier          │
└──────┬──────────────┬───────────────┬─────────┘
       ▼              ▼               ▼
   MySQL 8        Cloudinary      SMTP (Nodemailer)
   (Railway in    (destination,   (reservation received,
   production)    tour, gallery   status changes, tracking
                  images only)    links, password reset,
                                  admin alerts)
```

**Layering rule:** controllers only handle HTTP. All business rules live in services: slot reservation, totals, status transitions, payment status, cancellation policy.

**Auth (staff and admins only):** travelers never log in. JWT in an httpOnly, Secure, SameSite=Lax cookie. Lifetime is 1 day, or 30 days with "Remember me". A `tokenVersion` on each user revokes sessions on logout and password change. bcrypt hashes passwords (12 rounds). Reset tokens are stored only as SHA-256 hashes with a 30-minute expiry.

**Roles**

| Capability | ADMIN | STAFF | Traveler (no account) |
|---|:-:|:-:|:-:|
| Browse site, send inquiry, make a reservation | ✓ | ✓ | ✓ |
| View or cancel **own** reservation, review a completed trip | | | ✓ (reference + emailed link) |
| Manage reservations, record payments, answer inquiries, manage schedules | ✓ | ✓ | |
| Manage catalogue, gallery and reviews | ✓ | ✓ | |
| Void payments, manage staff, website settings, reports, activity log | ✓ | | |

The `CUSTOMER` role row and `bookings.customer_id` stay in the database for compatibility but are unused: the API has no sign-up, refuses customer logins and ignores customer sessions, and never links a booking to an account. "Customers" in the admin dashboard are the people who booked, grouped by contact email.

---

## 3. Reservation flow

```
Tour detail → [Book] → 1 Schedule → 2 Travelers (count) → 3 Traveler details
→ 4 Contact (prefilled if logged in; name/email/phone if guest) → 5 Special requests
→ 6 Review → Submit → Confirmation page (reference no. + how to pay the agency)
```

### 3.1 `POST /api/bookings` (auth optional) runs in one Prisma transaction
1. **Idempotency.** The client sends an `Idempotency-Key` (a UUID made once per wizard session). If a booking with that key already exists, the API returns that booking instead of creating another. This, plus a submit button that disables itself, prevents duplicate submissions.
2. Load the schedule and package. Reject unless the schedule is `OPEN`, the package and destination are `ACTIVE`, the departure date is in the future, and the traveler count is within the package's min/max.
3. **Atomic traveler count** (race-safe, no lost updates). There is **no seat limit for customers**: when a departure has more travelers than the agency can take, staff pass the extra travelers to a partner (sister) agency.
   ```sql
   UPDATE tour_schedules SET reserved_slots = reserved_slots + :n
    WHERE id = :id AND status = 'OPEN';
   ```
   If 0 rows are updated (staff closed the date meanwhile), the API returns **409 "This schedule is no longer open for reservations"**.
4. `unitPrice = schedule.priceOverride ?? package.price` and `total = unitPrice × travelers`. Both are computed on the server and stored as a snapshot. Client totals are ignored.
5. Insert the booking with its reference (`OIP-YYMMDD-XXXXXX`, unique and retried on collision), its guests, and the first status-history row.
6. Generate a 32-byte random tracking token. Store only its SHA-256 hash.
7. Commit. **After** commit, email the traveler (with the private tracking link), email `ADMIN_NOTIFY_EMAILS`, and create in-app notifications for ADMIN and STAFF. A mail failure never rolls back a reservation.

Seats are held from the moment of submission while the booking is `PENDING`, and stay held while it is `CONFIRMED`. They are released in a transaction on `REJECTED` and `CANCELLED`. `max_capacity` is the agency's own planning number ("seats we can take"): customers never see it or any seat count, and reservations may go over it. Staff see `reserved_slots` against it in the admin, and departures above it are flagged **Over capacity** with the number to transfer (`overCapacityBy`). Staff stop bookings on a date by **closing** it.

### 3.2 Status machine
```
PENDING ──► CONFIRMED ──► COMPLETED   (only on or after the travel date)
   │            │
   ├──► REJECTED (admin; reason required)          ← releases seats
   └──► CANCELLED ◄── (staff, or the traveler via the tracking link)   ← releases seats
```
- Every change writes `booking_status_history` (from, to, by whom or null for a guest, remarks) and notifies the customer.
- **Traveler cancellation (via the tracking link):** a `PENDING` booking can be cancelled any time before departure. A `CONFIRMED` booking can be cancelled until `package.cancellationCutoffDays` before departure. After that, only the admin can cancel. Refunds follow the agency policy (no refund except for a physical emergency or weather) and are recorded by staff as a manual REFUND entry.
- **Cancelling a schedule** cancels every active booking on it in one transaction and notifies each customer.

### 3.3 Guest tracking (secure verification)
- The confirmation email contains `https://<site>/bookings/track/<ref>?t=<token>`. The confirmation page also shows the link once.
- `GET /api/bookings/track/:ref` with header `X-Booking-Token` returns the booking only when the SHA-256 of the token matches (constant-time compare). The internal admin notes are never returned.
- **Lost link:** the "Find my reservation" form takes the reference and the email. If they match, the API **rotates** the token and emails a new link. The response is always the same generic message, so the form can't be used to discover bookings. It is rate-limited to 5 requests per 15 minutes per IP.
- The reference number alone never reveals any booking data.

### 3.4 Trips: several tours in one checkout
- Customers add departures to **My trip** (kept in the browser's localStorage, up to 5 tours) and send them together: `POST /api/bookings/trips` with `{ items: [{ scheduleId, numTravelers }], contact, specialRequests }` and an `Idempotency-Key`.
- One transaction creates a `trips` row (`TRP-…` reference) and one normal booking per tour, each with `trip_id` set. **All or nothing:** if any tour has too few seats, the whole request fails with `409` and `errors: [{ field: 'items[i]', … }]`, and no seats are held.
- One email and one private link (`/trips/:ref?t=…`) cover the whole trip. The same token also opens each reservation. "Find my reservation" accepts a trip reference too.
- Staff still confirm, reject or cancel **each reservation separately**. The admin list search matches trip references, and each reservation shows "Part of trip TRP-…".

### 3.5 After the reservation
- **Pick-up time.** Staff can set a pick-up time per reservation (`PATCH /api/admin/bookings/:id/pickup-time`, `HH:MM` or null). It is shown to the customer and in every email as "Pick-up at …"; without it, the departure time is used ("Pick-up from …").
- **"I've paid".** On the tracking page the customer enters the payment reference (and optionally the amount and a note): `POST /api/bookings/track/:ref/payment-claim`. It is only a note: staff get an in-app notification and an email, then **Record this payment** opens the payment dialog pre-filled, or **Not received** clears it (`POST /api/admin/bookings/:id/payment-claim/dismiss`). Recording any payment clears the note. The amount may not exceed the balance.
- **Cancellation requests.** After the online-cancellation cutoff the customer can still ask: `POST /api/bookings/track/:ref/cancel-request` (refused with 409 while online cancellation is still allowed). Staff approve (the reservation is cancelled as usual) or decline with a note that is emailed: `POST /api/admin/bookings/:id/cancel-request { approve, remarks }`.
- **Partner-agency transfer.** Staff record that some or all travelers go with a sister agency: `PATCH /api/admin/bookings/:id/transfer { transferredTo, transferredTravelers, transferNote }` (send `transferredTo: null` to undo). Staff-only; shown on the manifest.
- **Manifest.** `GET /api/admin/schedules/:id/manifest` is a landscape PDF for the guide or driver: pick-up time and place, lead traveler, phone, pax, status, amount to collect, notes. Sorted by pick-up time.
- **Reminder emails.** `reminderService` runs 1 minute after start-up and then every 30 minutes (off in tests, or with `REMINDERS_ENABLED=false`). The day before a confirmed tour it sends a trip reminder; up to 3 days before, while a confirmed reservation has a balance and no "I've paid" note, it sends one payment reminder. Each is sent once: `trip_reminder_sent_at` and `payment_reminder_sent_at` are claimed with a conditional update first, so two servers never send the same email.
- The admin list filters these with `?flag=payment_claim|cancel_request|transferred`, and the dashboard's **Needs attention** counts them.

### 3.6 Personal data (Data Privacy Act)
- **Consent.** `POST /api/bookings` and `POST /api/bookings/trips` require `acceptTerms: true`; `terms_accepted_at` is saved on the reservation (and trip).
- **Erasure on request.** `POST /api/admin/customers/erase { email, confirm: true }` (ADMIN). Refused with 409 while the person has a PENDING reservation or a CONFIRMED one that has not happened yet. Replaces name/email/phone with "Erased customer" / `erased@erased.invalid`, clears meeting place, requests, staff notes, "I've paid" and cancel-request notes, the private link, traveler details; renames their reviews "Former guest"; erases their inquiries; deletes the staff notifications that quote them. Amounts, payments and status history are kept. Sets `personal_data_erased_at`; erased reservations no longer appear under Customers. The activity log records the counts, never the email.
- **Retention.** `privacyService.start()` (from server.js, daily; off in tests or with `RETENTION_ENABLED=false`) erases reservations whose travel date is older than `legal.retentionYears` (Settings, 1–20, default 5), inquiries older than that, and trips whose reservations are all erased.
- **Legal pages.** The `legal` setting (public) holds the registered business name, registration and DOT numbers, privacy email, retention period, and the Privacy Policy and Terms texts (`## heading`, `- bullet`, blank line = new paragraph). The server stamps `privacyUpdatedOn` / `termsUpdatedOn` when a text changes. Empty texts show the drafts in `frontend/src/lib/legal.js`.
- **Storage.** `GET /api/admin/storage` (ADMIN) returns table sizes from `information_schema` (fresh, not the cached daily stats) and what can be cleaned. `POST /api/admin/storage/clean-up` deletes staff notifications older than 90 days and activity-log entries older than 2 years, then `OPTIMIZE TABLE` to give the space back; it also runs daily from server.js (with the retention job). Reservations, payments, tours, reviews and messages are never deleted. Shown under Settings → Storage.

---

## 4. Manual payments

Customers pay the agency directly by cash, GCash, Maya, bank transfer or other arrangements. The website **shows payment instructions** (account names and numbers from Website Settings) but processes nothing.

- `manual_payments` is separate from `bookings`. Each row is a **PAYMENT** or a **REFUND** with an amount, payment date, method, optional transaction reference, notes, `recorded_by` and the date recorded.
- Only ADMIN or STAFF can create or edit payment rows. Customers have **no write endpoint**, so they can only *see* their payment status and balance.
- Records are never deleted. A wrong entry is **voided** by an ADMIN (with a reason, who voided it and when), and every create, edit or void is written to `activity_logs`.
- After every change, in the same transaction, the booking's cached `amount_paid` and `payment_status` are recomputed from the non-voided rows:
  - `net = Σ PAYMENT − Σ REFUND`
  - `net ≥ total` → **PAID**; `net > 0` → **PARTIALLY_PAID**; refunds exist and `net ≤ 0` → **REFUNDED**; otherwise **UNPAID**
  - outstanding balance = `total − net`
- Revenue reports sum the non-voided rows by `payment_date`, PAYMENT minus REFUND.

### 4.1 Wise payment link (optional)
- In **Settings → Payments**, a **Wise** option can hold the agency's Wise open payment link. Only `https://wise.com/pay/…` links are accepted, on both the server and the form.
- For a **confirmed** reservation with a balance, the tracking page and the confirmation email show **Pay with Wise**. It opens Wise with `amount` (the balance in PHP, unless "Fill in the balance" is off), `currency=PHP` and `description=<reference>`.
- The customer pays on Wise's own site, and this website never touches the money or card details. Staff record the payment by hand with method **Wise** once it arrives, and the revenue report has a Wise column.

---

## 5. Database (20 tables)

The schema is in `backend/prisma/schema.prisma`.

```mermaid
erDiagram
  roles ||--o{ users : has
  destinations ||--o{ destination_images : has
  destinations ||--o{ tour_packages : offers
  tour_categories ||--o{ tour_packages : groups
  tour_packages ||--o{ tour_images : has
  tour_packages ||--o{ tour_inclusions : has
  tour_packages ||--o{ tour_exclusions : has
  tour_packages ||--o{ tour_itineraries : "day by day"
  tour_packages ||--o{ tour_schedules : "runs on"
  users |o--o{ bookings : "makes (null = guest)"
  tour_packages ||--o{ bookings : "booked as"
  tour_schedules ||--o{ bookings : fills
  bookings ||--o{ booking_guests : travelers
  bookings ||--o{ booking_status_history : audits
  bookings ||--o{ manual_payments : "paid via"
  users ||--o{ manual_payments : records
  bookings |o--o| reviews : "may get one"
  tour_packages ||--o{ reviews : receives
  users ||--o{ notifications : receives
  users |o--o{ inquiries : "submits / handles"
  users ||--o{ activity_logs : performs
  users ||--o{ website_settings : edits
```

### 5.1 Changes from the v1 schema (migration 2)

| Table | Change | Why |
|---|---|---|
| `bookings` | `customer_id` → **nullable** (null = guest). Uses the existing `contact_name/email/phone`. | Guest bookings |
| `bookings` | **add** `guest_access_token_hash` CHAR(64), `idempotency_key` VARCHAR(64) UNIQUE, `amount_paid` DECIMAL(12,2), `admin_notes` TEXT | Guest tracking, no duplicate submissions, outstanding balance, internal notes |
| `bookings` | **drop** `hold_expires_at`. `payment_status` becomes UNPAID / PARTIALLY_PAID / PAID / REFUNDED | No payment holds; spec statuses |
| `payments` + `payment_proofs` | **replaced by** `manual_payments` (type, amount, payment_date, method, transaction_reference, notes, recorded_by, updated_by, voided_at/by/reason) | Manual tracking only |
| `tour_schedules` | status OPEN / CLOSED / CANCELLED / COMPLETED (**drop FULL**: "full" is derived from slots) | Can't drift from the real count |
| `tour_packages` | **add** `travel_requirements` TEXT | Shown on the package detail page |
| `destination_images`, `tour_images` | **add** `caption`, `show_in_gallery` | The Gallery page reuses these, grouped by destination or package. No duplicate image table. |
| `reviews` | `booking_id` and `customer_id` → **nullable**. **Add** `reviewer_name`, `is_featured`. | Guests can review from their tracking link. The admin can enter testimonials from Facebook. Homepage testimonials are featured reviews. |
| `inquiries` | status NEW / IN_PROGRESS / RESOLVED. **Add** `archived_at`. | Archive is separate from status |
| `staff_permissions`, `newsletter_subscribers` | **dropped** | Not in the v2 scope. STAFF get the fixed abilities in the roles table in §2. |
| `website_settings` | key `payment_methods` → `payment_instructions` | Pay-the-agency instructions, not payment methods |

**Unchanged:** `roles`, `users`, `destinations`, `tour_categories`, `tour_inclusions`, `tour_exclusions`, `tour_itineraries`, `booking_guests`, `booking_status_history`, `notifications`, `activity_logs`.

**Integrity rules:** money is `DECIMAL(12,2)`. Destinations, packages, schedules, bookings and payments use `onDelete: Restrict`: anything with history is **archived** (status) or **voided**, never deleted. Indexes cover every foreign key plus status fields, `price`, `duration_days`, `departure_date`, `travel_date`, `created_at`, `payment_date`, `contact_email`, `(entity_type, entity_id)` and `(user_id, read_at)`.

---

## 6. API surface

| Area | Endpoints (`/api`) | Access |
|---|---|---|
| Health | `GET /health` | public |
| Auth (staff/admin only) | `POST /auth/login · /logout · /forgot-password · /reset-password`, `GET /auth/me`, `PATCH /auth/me`, `PATCH /auth/me/password` | public / staff |
| Catalogue | `GET /home` (homepage bundle), `/destinations` (q, region, featured, page), `/destinations/:slug`, `/categories`, `/tours` (q, destination, category, minPrice, maxPrice, minDays, maxDays, date, available, featured, sort, page), `/tours/:slug`, `/tours/:slug/schedules` (from, to), `/gallery` (destination, tour) | public |
| Site content | `GET /settings/public`, `GET /reviews/featured`, `POST /inquiries` | public |
| Reservations | `POST /bookings` (no account; **Idempotency-Key** header required; always returns the private tracking token) | public |
| Guest tracking | `POST /bookings/track/lookup`, `GET /bookings/track/:ref`, `POST /bookings/track/:ref/cancel`, `POST /bookings/track/:ref/review` (**X-Booking-Token** header) | token |
| Notifications | `GET /notifications` (unread), `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | logged in |
| Admin: overview | `GET /admin/stats` | ADMIN, STAFF |
| Admin: catalogue | `/admin/destinations` (CRUD, `POST /:id/cover`, `POST /:id/images`), `/admin/categories` (CRUD), `/admin/tours` (CRUD with inclusions/exclusions/itinerary, `POST /:id/cover`, `POST /:id/images`), `GET /admin/gallery`, `PATCH\|DELETE /admin/images/:type/:id` | ADMIN, STAFF |
| Admin: schedules | `/admin/schedules` (CRUD), `POST /admin/schedules/bulk`, `POST /:id/cancel`, `POST /:id/complete` | ADMIN, STAFF |
| Admin: reservations | `GET /admin/bookings` (q, status, paymentStatus, tourPackageId, type, travel/booked date range, sort), `GET /:id`, `PATCH /:id/status`, `PATCH /:id/notes`, `GET /:id/print` (PDF) | ADMIN, STAFF |
| Admin: payments | `POST /admin/bookings/:id/payments` (PAYMENT or REFUND), `GET /admin/payments` (+ totals), `GET /admin/payments/outstanding`, `PATCH /admin/payments/:id` · `POST /admin/payments/:id/void` (**ADMIN**) | ADMIN, STAFF |
| Admin: people | `GET /admin/customers` (people who booked, grouped by email), `GET /admin/customers/detail?email=` (their reservations) · `GET /admin/staff` · `POST/PATCH /admin/staff` (**ADMIN**) | ADMIN, STAFF |
| Admin: inquiries & reviews | `/admin/inquiries` (list, get, `PATCH` status/assign/reply, `PATCH /:id/archive`), `/admin/reviews` (list, `POST` testimonial, `PATCH` moderate/feature/reply, `DELETE` testimonial) | ADMIN, STAFF |
| Admin: settings & reports | `GET /admin/settings`, `PUT /admin/settings/:key`, `POST /admin/uploads`, `GET /admin/reports/:type?format=json\|csv\|xlsx\|pdf` (bookings, monthly-reservations, annual-reservations, popular-destinations, popular-packages, customers, payments, revenue), `GET /admin/activity-logs` | **ADMIN** |

Response envelope: `{ success, data, meta?, message?, errors? }`.

---

## 7. Security checklist

- JWT in an httpOnly cookie. bcrypt passwords. Role checks on every `/admin/*` route on the **server**, so hiding admin links in the UI isn't the security.
- **Ownership:** a reservation is opened only with its reference **and** a valid tracking token (stored as a hash). Wrong reference and wrong token give the same 404.
- **Validation:** express-validator on every body, query and param. Prices, totals and statuses never come from the client.
- **Rate limits:** global API limit, plus strict limits on login, forgot password, reservation lookup, inquiry and booking submission.
- **Uploads:** admin only, JPEG/PNG/WebP, size limit, memory storage straight to Cloudinary. Only the URL and `public_id` are stored.
- **Errors:** no stack traces or internals in production. Passwords, token hashes and admin notes are never serialized to customers.
- **Audit:** `activity_logs` records every admin create, update, status change, payment record or void, and settings change (who, what, IP).
- **Secrets:** stay in `.env`, which is git-ignored. Only `VITE_API_BASE_URL` is exposed to the browser.

---

## 8. Folder structure (✅ exists · ✏️ modify · ➕ create)

```
onit/
├── docs/ARCHITECTURE.md                         ✏️ this document
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma                        ✏️ v2 changes (§5.1)
│   │   ├── migrations/20261214143910_init/      ✅ keep
│   │   ├── migrations/<ts>_v2_reservations/     ➕ generated
│   │   └── seed.js                              ✏️ remove payment/permission bits, add requirements, gallery, testimonials
│   ├── src/
│   │   ├── app.js, server.js                    ✅ mount new routers only
│   │   ├── config/ env.js ✏️ · prisma ✅ · cloudinary ✅ · mailer ✅
│   │   ├── middleware/ errorHandler ✅ · notFound ✅ · authenticate ➕ · optionalAuth ➕ · authorize ➕ · validate ➕ · upload ➕ · rateLimiters ➕
│   │   ├── routes/ index ✏️ · auth · catalogue · bookings · tracking · reviews · inquiries · notifications · admin/*  ➕
│   │   ├── controllers/                         ➕ one per area
│   │   ├── services/ bookingService · paymentService · trackingService · notificationService · emailService · uploadService · reportService · activityLogService ➕
│   │   ├── validators/                          ➕
│   │   ├── emails/                              ➕ HTML templates
│   │   └── utils/ ApiError ✅ · referenceNo · tokens · money · pagination · slugify · dates ➕
│   ├── tests/                                   ➕ Jest + Supertest (test DB)
│   └── .env.example                             ✏️
└── frontend/
    ├── public/brand/                            ✅ logo
    ├── src/
    │   ├── lib/ api · format · dates · tourFilters · navigation  ✅
    │   ├── hooks/ useApi · usePageTitle          ✅
    │   ├── context/ SettingsProvider (public settings)  ✅
    │   ├── components/ ui/ · layout/ (Navbar, Footer, SiteLayout) · catalogue/ (TourCard, DestinationCard, ReviewCard)  ✅
    │   ├── test/ setup · fixtures · mockApi · renderWithRouter  ✅ (Vitest)
    │   ├── index.css                            ✅ brand / accent / sea scales
    │   ├── App.jsx                              ✅ router
    │   ├── context/ AuthProvider (session via /auth/me; clears on any 401)  ✅
    │   ├── services/  hooks/  utils/            ➕
    │   ├── components/ ui/ · layout/ · tours/ · booking/ · admin/  ➕
    │   ├── components/layout/ SiteLayout ✅ · AccountLayout ✅ · AdminLayout ➕
    │   ├── components/auth/ RouteGuards (RequireAuth with roles, GuestOnly)  ✅
    │   └── pages/
    │       ├── public/  Home · About · Destinations · DestinationDetail · Tours · TourDetail · Gallery · Contact · NotFound  ✅
    │       ├── auth/    Login (staff) · ForgotPassword · ResetPassword  ✅
    │       ├── booking/ BookingWizard · BookingConfirmation · TrackBooking
    │       └── admin/   Profile ✅ · Overview · Destinations · Tours · Schedules · Reservations · ReservationDetail
    │                    · Customers · Payments · Inquiries · Reviews · Gallery · Reports · Staff · Settings · ActivityLog
    └── .env.example                             ✅
```

---

## 9. Environment changes

- **Remove:** `PAYMENT_GATEWAY_PROVIDER`, `PAYMENT_GATEWAY_SECRET_KEY`, `PAYMENT_GATEWAY_WEBHOOK_SECRET`, `ALLOW_BOOKING_WITHOUT_PAYMENT`, `PENDING_BOOKING_HOLD_HOURS`
- **Add:** `ADMIN_NOTIFY_EMAILS` (comma-separated addresses that get new-reservation alerts), `TEST_DATABASE_URL` (used by Jest only)
- **Keep:** everything else in `.env.example`

---

## 10. Phases

| # | Phase | Deliverables | Testing |
|---|---|---|---|
| 1 ✅ | Inspect and update architecture | This document | n/a |
| 2 ✅ | Database | schema v2, migration 2, seed update, env cleanup | migrate on a fresh DB; seed twice (idempotent) |
| 3 ✅ | Backend APIs | auth, catalogue, bookings + tracking, admin CRUD, manual payments, inquiries, notifications, reports, audit log | Jest + Supertest: auth, RBAC, **concurrent booking for the last seat**, idempotency, guest token, payment recompute |
| 4 ✅ | Customer website | Home, About, Destinations, Tours, Tour detail, Gallery, Contact, shared layout | Vitest + Testing Library (filters, departure picker, contact form), build, lint, screenshot pass desktop + mobile |
| 5 ✅ | Login UI (changed: **staff only**) | staff login at /admin/login, forgot/reset, profile, logout; customer sign-up and accounts removed by client decision | Vitest (forms, guards, safe redirects) + browser runs on the dev API (cookie flags, session revocation, remember-me, no sign-up anywhere) |
| 6 ✅ | Booking UI | 5-step wizard at /book/:slug (no account; draft kept per tab; Idempotency-Key), confirmation, tracking page /bookings/track/:ref (view, payments and balance, cancel, review), "find my reservation" at /bookings/track | Vitest (wizard steps, seat cap, server errors, retry with the same key, tracking/cancel/review) + browser runs on the dev API (full booking, emailed link, lost response, **two travelers racing for the last 2 seats**) |
| 7 ✅ | Admin dashboard | separate staff layout (lazy-loaded); overview with monthly chart; reservations list/detail (confirm, reject, cancel, complete, notes, print slip); schedules (add, add many, edit, close, cancel, complete, delete); tours, destinations, categories, photos; customers; gallery; reviews and testimonials; staff accounts and website settings (ADMIN only) | Vitest (role-based menu and redirects, status actions, schedule and tour forms, settings) + browser runs on the dev API with a real STAFF login (403 on admin-only API, instant logout when deactivated) |
| 8 ✅ | Manual payments UI | record payment / refund on a reservation (defaults to the balance, no future dates), edit, void with reason (ADMIN only), payments list with totals and filters, balances-due list | backend: amount limits, edit cannot drop below what was refunded, void ordering; Vitest dialogs + roles; browser run (record → edit → refund → void, balances update) |
| 9 ✅ | Reports, inquiries, notifications | reports page (8 reports, on-screen preview, CSV / Excel / PDF downloads, ADMIN only); inquiry inbox (search, status, assign to active staff, reply by email, archive); notification bell (unread count every minute, opens the linked page) | backend: assignment rules, clearing fields with null; Vitest; browser run including real downloads and mobile layout |
| 10 | Full QA | regression run, bug fixes, deployment to Railway (API + MySQL) and the frontend host | full test suite + checklist |

---

## 11. Defaults applied (can still be changed)

1. **STAFF role kept** with the fixed abilities in §2, with no per-staff permission matrix.
2. **Pending reservations hold seats** until an admin confirms or rejects them. There's no automatic expiry, because there's no online payment to wait for.
3. **Testimonials** are featured reviews. The admin can also enter them by hand (for example from Facebook reviews).
4. **Partial payments** of any amount are allowed. The outstanding balance is tracked.
5. **Refunds** are only for a physical emergency or weather. Staff record them as a REFUND entry.
6. **No customer accounts** (client decision, 2026-12-16). Travelers book without registering and come back through the reference number + emailed link. Only staff and admins log in, at `/admin/login`.

## 12. Open items from the client

Phone number, business hours, Facebook page link, tagline, the real seats per day and pick-up time for the Underground River Tour, the accounts customers pay to (GCash, Maya, bank) for the payment instructions, additional tours, travel photos for the hero and gallery, and a transparent-background logo (PNG or SVG).
