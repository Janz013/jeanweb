/** Data shaped like real API responses (copied from the dev API). */
export const settings = {
  company: { name: 'On-It Palawan Travel and Tours Services', shortName: 'On-It Palawan', email: 'agency@test.local', phone: null, address: 'Puerto Princesa City, Palawan, Philippines', businessHours: null, tagline: null, currency: 'PHP', currencySymbol: '₱' },
  social: { facebook: null },
  about: { mission: null, vision: null, history: null, background: null, services: ['Underground River tours'], whyChooseUs: ['Licensed tour guides, boatmen and drivers'] },
  cancellation_policy: { summary: 'All bookings are non-refundable, except in the cases listed below.', refundableCases: ['Physical emergency', 'Bad weather'], notes: 'Refunds are processed manually.' },
  booking: { onlinePayments: false },
}

export const tourCard = {
  id: 1,
  title: 'Underground River Tour',
  slug: 'underground-river-tour',
  shortDescription: 'Paddle into the Puerto Princesa Underground River.',
  price: '2500.00',
  offersJoiners: true,
  offersPrivate: false,
  privatePrice: null,
  durationDays: 1,
  durationNights: 0,
  coverImageUrl: null,
  isFeatured: true,
  destination: { id: 1, name: 'Puerto Princesa', slug: 'puerto-princesa' },
  category: { id: 1, name: 'Puerto Princesa Tours', slug: 'puerto-princesa-tours' },
  nextDeparture: '2026-12-16',
  rating: { average: 0, count: 0 },
}

// Public departures carry no seat counts: customers are never limited by capacity.
const schedule = (id, date, extra = {}) => ({ id, departureDate: date, departureTime: '07:00', status: 'OPEN', price: '2500.00', ...extra })

export const tourDetail = {
  ...tourCard,
  description: 'Travel from Puerto Princesa City to Sabang.',
  travelRequirements: 'Bring a valid ID.\nWear clothes that can get wet.',
  maxTravelersPerBooking: 20,
  meetingPoint: 'Hotel pick-up within the city',
  cancellationCutoffDays: 1,
  images: [],
  inclusions: ['Buffet Lunch', 'Licensed Tour Guide'],
  exclusions: [],
  itinerary: [{ dayNumber: 1, title: 'Puerto Princesa Underground River', description: 'Boat ride and cave tour.', meals: 'Lunch', accommodation: null }],
  reviews: [],
  schedules: [schedule(2, '2026-12-16'), schedule(3, '2026-12-17'), schedule(4, '2026-12-18')],
}

export const destination = {
  id: 1,
  name: 'Puerto Princesa',
  slug: 'puerto-princesa',
  country: 'Philippines',
  city: 'Puerto Princesa City, Palawan',
  shortDescription: "Palawan's capital.",
  description: 'Gateway to the Underground River.',
  coverImageUrl: null,
  packageCount: 1,
}

export const staffUser = {
  id: 2,
  firstName: 'Ana',
  lastName: 'Reyes',
  fullName: 'Ana Reyes',
  email: 'ana@onit.test',
  phone: '0917 123 4567',
  avatarUrl: null,
  role: 'STAFF',
  status: 'ACTIVE',
  createdAt: '2026-12-01T02:00:00.000Z',
}

export const adminUser = { ...staffUser, id: 1, firstName: 'On-It', lastName: 'Admin', fullName: 'On-It Admin', email: 'admin@onit.test', role: 'ADMIN' }

/** A reservation as GET /bookings/track/:ref returns it. Pass a travel date relative to today. */
export const trackedBooking = (overrides = {}) => ({
  id: 10,
  referenceNo: 'OIP-261216-AB12CD',
  status: 'PENDING',
  paymentStatus: 'UNPAID',
  travelDate: '2027-01-20',
  numTravelers: 2,
  unitPrice: '2500.00',
  totalAmount: '5000.00',
  amountPaid: '0.00',
  balance: '5000.00',
  depositAmount: '2500.00',
  depositDue: '2500.00',
  acceptedAt: null,
  contactName: 'Maria Santos',
  contactEmail: 'maria@example.com',
  contactPhone: '0917 555 0101',
  specialRequests: null,
  cancellationReason: null,
  createdAt: '2026-12-16T02:00:00.000Z',
  tourPackage: { id: 1, title: 'Underground River Tour', slug: 'underground-river-tour', coverImageUrl: null, durationDays: 1, meetingPoint: 'Hotel pick-up within the city', cancellationCutoffDays: 1 },
  schedule: { id: 3, departureDate: '2027-01-20', departureTime: '07:00', status: 'OPEN' },
  travelers: [
    { id: 1, fullName: 'Maria Santos', guestType: 'ADULT', isLead: true },
    { id: 2, fullName: 'Juan Santos', guestType: 'CHILD', isLead: false },
  ],
  payments: [],
  statusHistory: [{ fromStatus: null, toStatus: 'PENDING', remarks: null, createdAt: '2026-12-16T02:00:00.000Z' }],
  hasReview: false,
  ...overrides,
})
