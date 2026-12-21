/* eslint-disable no-console */
/**
 * Seed data for On-It Palawan Travel and Tours Services.
 * Safe to re-run: everything is upserted or skipped when it already exists.
 *
 *   npm run db:seed
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const TZ = process.env.APP_TIMEZONE || 'Asia/Manila';
const SALT = Number.parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);
const SCHEDULE_DAYS_AHEAD = 30; // daily departures to pre-create
const DEFAULT_CAPACITY = 20; // placeholder: change per day in the admin later

// ─────────────────────────── Business data ───────────────────────────

const COMPANY = {
  name: 'On-It Palawan Travel and Tours Services',
  shortName: 'On-It Palawan',
  tagline: null, // to be provided
  email: 'on.it.palawan.travelanstours@gmail.com',
  phone: null, // to be provided
  businessHours: null, // to be provided
  address: 'Puerto Princesa City, Palawan, Philippines',
  city: 'Puerto Princesa City',
  country: 'Philippines',
  currency: 'PHP',
  currencySymbol: '₱',
};

const SOCIAL = {
  facebook: null, // Facebook page URL to be provided
};

const BRANDING = {
  // Served by the frontend from /public/brand. Can be replaced via Website Settings (Phase 3e).
  logoUrl: '/brand/logo-wide.jpg',
  logoSquareUrl: '/brand/logo.jpg',
  colors: { primary: '#0e3d5c', accent: '#fd735c', sea: '#0acabd' },
};

const CANCELLATION_POLICY = {
  refundable: false,
  summary: 'All bookings are non-refundable, except in the cases listed below.',
  refundableCases: [
    'Physical emergency of a guest (for example, an injury) supported by proof such as a medical certificate.',
    'Tour cancelled or not pushing through because of bad weather or a government/park advisory.',
  ],
  notes:
    'Refund requests are reviewed by our staff. Approved refunds are processed manually through the original payment channel.',
};

// v2: reservations only. Customers pay the agency directly; staff record payments manually.
const BOOKING_SETTINGS = {
  onlinePayments: false,
  allowPartialPayments: true, // any amount; outstanding balance is tracked
  refundsHandledBy: 'STAFF_MANUAL',
  pendingHoldsSeats: true, // PENDING reservations hold seats until an admin confirms or rejects
};

// Shown to customers after booking: how to pay the agency OUTSIDE the website.
// Account details are filled in by the admin in Website Settings.
const PAYMENT_INSTRUCTIONS = {
  intro:
    'No payment is taken on this website. After we confirm your reservation, please pay On-It Palawan directly ' +
    'using any of the options below and keep your receipt or transaction reference.',
  options: [
    { method: 'CASH', label: 'Cash', details: 'Pay at our office or to your tour coordinator.' },
    { method: 'GCASH', label: 'GCash', accountName: null, accountNumber: null },
    { method: 'MAYA', label: 'Maya', accountName: null, accountNumber: null },
    { method: 'BANK_TRANSFER', label: 'Bank transfer', bankName: null, accountName: null, accountNumber: null },
  ],
};

// About page content: to be provided by the agency (editable in Website Settings).
const ABOUT = {
  background: null,
  history: null,
  mission: null,
  vision: null,
  services: ['Puerto Princesa day tours', 'Underground River tours', 'Van transfers'],
  whyChooseUs: [
    'Licensed tour guides, boatmen and drivers',
    'Roundtrip van transfers from your hotel in the city',
    'Environmental and parking fees already included',
    'Easy online reservation, then pay us directly',
  ],
};

// Settings keys from schema v1 that no longer exist.
const OBSOLETE_SETTING_KEYS = ['payment_methods'];

const CATEGORIES = [
  {
    name: 'Puerto Princesa Tours',
    slug: 'puerto-princesa-tours',
    description: 'Day tours in and around Puerto Princesa City, Palawan.',
  },
];

const DESTINATIONS = [
  {
    name: 'Puerto Princesa',
    slug: 'puerto-princesa',
    region: 'MIMAROPA',
    city: 'Puerto Princesa City, Palawan',
    isFeatured: true,
    shortDescription:
      "Palawan's capital and gateway to the Underground River, island-hopping in Honda Bay, and the city's food and culture.",
    description:
      'Puerto Princesa is the capital of Palawan and the jump-off point for some of the province’s best-known trips. ' +
      'It is home to the Puerto Princesa Subterranean River National Park, a UNESCO World Heritage Site and one of the ' +
      'New 7 Wonders of Nature, along with island-hopping in Honda Bay and easygoing city tours.',
  },
];

const PACKAGES = [
  {
    slug: 'underground-river-tour',
    title: 'Underground River Tour',
    destinationSlug: 'puerto-princesa',
    categorySlug: 'puerto-princesa-tours',
    price: '2500.00',
    durationDays: 1,
    durationNights: 0,
    meetingPoint: 'Hotel pick-up within Puerto Princesa City proper',
    // Customers can cancel a confirmed reservation until 1 day before the tour (no refund unless
    // the policy exceptions apply). To be confirmed by the agency.
    cancellationCutoffDays: 1,
    // DRAFT: to be confirmed by the agency.
    travelRequirements:
      'Bring a valid ID for each adult guest.\n' +
      'Full names, ages and nationalities of all guests are needed to secure the Underground River permit, so ' +
      'please make sure the traveler details in your reservation are complete and correct.\n' +
      'Wear comfortable clothes and footwear that can get wet.',
    isFeatured: true,
    shortDescription:
      'Paddle into the Puerto Princesa Underground River, a UNESCO World Heritage Site and one of the New 7 Wonders of Nature.',
    description:
      'Travel from Puerto Princesa City to Sabang, the jump-off point of the Puerto Princesa Subterranean River National Park. ' +
      'From the wharf, a short boat ride takes you along the coast to the mouth of the Underground River, one of the longest ' +
      'navigable underground rivers in the world. A paddle boat carries you into the cave, past vast chambers and limestone ' +
      'formations shaped over millions of years, with an audio device guiding you through. After the river tour, enjoy a ' +
      'buffet lunch in Sabang before heading back to the city.',
    inclusions: [
      'Buffet Lunch',
      'Licensed Tour Guide',
      'Licensed Boat and Boatman',
      'Roundtrip Van Transfer',
      'Licensed Driver',
      'Hard Helmet',
      'Life Vest',
      'Audio Device',
      'Environmental Fee',
      'Parking Fee',
    ],
    exclusions: [],
    itinerary: [
      {
        dayNumber: 1,
        title: 'Puerto Princesa Underground River',
        description:
          'Hotel pick-up in Puerto Princesa City and van transfer to Sabang. Boat ride from Sabang Wharf to the Underground ' +
          'River, then the paddle-boat cave tour with an audio guide. Buffet lunch in Sabang, then return transfer to your hotel ' +
          'in the afternoon.',
        meals: 'Lunch',
      },
    ],
  },
];

// ─────────────────────────────── Helpers ───────────────────────────────

/** Today's calendar date in Manila, shifted by `offset` days, as a UTC-midnight Date (for @db.Date). */
function manilaDate(offset = 0) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
}

// ─────────────────────────────── Seeders ───────────────────────────────

async function seedRoles() {
  const roles = [
    { name: 'ADMIN', description: 'Full access to every module' },
    { name: 'STAFF', description: 'Access limited to granted permissions' },
    // Kept for existing data only: the public books as guests and cannot sign up or log in.
    { name: 'CUSTOMER', description: 'Not used: customers book as guests without an account' },
  ];
  for (const r of roles) {
    await prisma.role.upsert({ where: { name: r.name }, update: {}, create: r });
  }
  return Object.fromEntries((await prisma.role.findMany()).map((r) => [r.name, r.id]));
}

async function seedUser({ roleId, email, password, firstName, lastName, phone }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { user: existing, created: false };
  const user = await prisma.user.create({
    data: {
      roleId,
      email,
      firstName,
      lastName,
      phone,
      passwordHash: await bcrypt.hash(password, SALT),
      emailVerifiedAt: new Date(),
    },
  });
  return { user, created: true };
}

async function seedUsers(roleIds) {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const admin = await seedUser({
    roleId: roleIds.ADMIN,
    email: adminEmail,
    password: adminPassword,
    firstName: 'On-It',
    lastName: 'Admin',
  });

  return { admin, adminEmail, adminPassword };
}

async function seedCatalogue() {
  for (const c of CATEGORIES) {
    await prisma.tourCategory.upsert({ where: { slug: c.slug }, update: c, create: c });
  }
  for (const d of DESTINATIONS) {
    await prisma.destination.upsert({ where: { slug: d.slug }, update: d, create: d });
  }

  const packages = [];
  for (const p of PACKAGES) {
    const { inclusions, exclusions, itinerary, destinationSlug, categorySlug, ...fields } = p;
    const destination = await prisma.destination.findUniqueOrThrow({ where: { slug: destinationSlug } });
    const category = await prisma.tourCategory.findUniqueOrThrow({ where: { slug: categorySlug } });
    const data = { ...fields, destinationId: destination.id, categoryId: category.id };

    const pkg = await prisma.$transaction(async (tx) => {
      const saved = await tx.tourPackage.upsert({ where: { slug: p.slug }, update: data, create: data });
      // Child lists are fully owned by the package: replace them so re-runs stay in sync.
      await tx.tourInclusion.deleteMany({ where: { tourPackageId: saved.id } });
      await tx.tourExclusion.deleteMany({ where: { tourPackageId: saved.id } });
      await tx.tourItinerary.deleteMany({ where: { tourPackageId: saved.id } });
      await tx.tourInclusion.createMany({
        data: inclusions.map((item, i) => ({ tourPackageId: saved.id, item, sortOrder: i })),
      });
      if (exclusions.length) {
        await tx.tourExclusion.createMany({
          data: exclusions.map((item, i) => ({ tourPackageId: saved.id, item, sortOrder: i })),
        });
      }
      await tx.tourItinerary.createMany({
        data: itinerary.map((day) => ({ tourPackageId: saved.id, ...day })),
      });
      return saved;
    }, { maxWait: 20_000, timeout: 60_000 }); // a remote database (e.g. Railway) is slower than one on this computer
    packages.push(pkg);
  }
  return packages;
}

async function seedSchedules(packages) {
  let created = 0;
  for (const pkg of packages) {
    for (let i = 1; i <= SCHEDULE_DAYS_AHEAD; i++) {
      const departureDate = manilaDate(i);
      const exists = await prisma.tourSchedule.findFirst({
        where: { tourPackageId: pkg.id, departureDate },
        select: { id: true },
      });
      if (exists) continue;
      await prisma.tourSchedule.create({
        data: {
          tourPackageId: pkg.id,
          departureDate,
          returnDate: departureDate,
          departureTime: '07:00',
          maxCapacity: DEFAULT_CAPACITY,
        },
      });
      created++;
    }
  }
  return created;
}

/**
 * By default settings are only created, never overwritten, so admin edits survive re-seeding.
 * `npm run db:seed -- --reset-settings` overwrites them with the defaults in this file.
 */
async function seedSettings(adminId, { reset = false } = {}) {
  const settings = {
    company: COMPANY,
    social: SOCIAL,
    branding: BRANDING,
    about: ABOUT,
    cancellation_policy: CANCELLATION_POLICY,
    booking: BOOKING_SETTINGS,
    payment_instructions: PAYMENT_INSTRUCTIONS,
  };
  await prisma.websiteSetting.deleteMany({ where: { key: { in: OBSOLETE_SETTING_KEYS } } });
  for (const [key, value] of Object.entries(settings)) {
    await prisma.websiteSetting.upsert({
      where: { key },
      update: reset ? { value, updatedById: adminId } : {},
      create: { key, value, updatedById: adminId },
    });
  }
  return Object.keys(settings);
}

// ──────────────────────────────── Main ────────────────────────────────

async function main() {
  const roleIds = await seedRoles();
  const { admin, adminEmail, adminPassword } = await seedUsers(roleIds);
  const packages = await seedCatalogue();
  const schedulesCreated = await seedSchedules(packages);
  const resetSettings = process.argv.includes('--reset-settings');
  const settingKeys = await seedSettings(admin.user.id, { reset: resetSettings });

  console.log('\nSeed complete');
  console.log(`  Roles:      ${Object.keys(roleIds).join(', ')}`);
  console.log(`  Settings:   ${settingKeys.join(', ')}${resetSettings ? ' (reset to defaults)' : ''}`);
  console.log(`  Packages:   ${packages.map((p) => p.title).join(', ')}`);
  console.log(`  Schedules:  ${schedulesCreated} new daily departures (next ${SCHEDULE_DAYS_AHEAD} days)`);
  console.log(`  Admin:      ${adminEmail}${admin.created ? '' : ' (already existed, password unchanged)'}`);
  if (admin.created && !process.env.SEED_ADMIN_PASSWORD) {
    console.log(`  Admin pass: ${adminPassword}   <- generated; save it now, it is not shown again`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
