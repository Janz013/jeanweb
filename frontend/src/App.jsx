import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import SiteLayout from './components/layout/SiteLayout'
import { GuestOnly, RequireAuth } from './components/auth/RouteGuards'
import { Loading } from './components/ui/States'
import HomePage from './pages/public/HomePage'
import AboutPage from './pages/public/AboutPage'
import LegalPage from './pages/public/LegalPage'
import ToursPage from './pages/public/ToursPage'
import TourDetailPage from './pages/public/TourDetailPage'
import DestinationsPage from './pages/public/DestinationsPage'
import DestinationDetailPage from './pages/public/DestinationDetailPage'
import GalleryPage from './pages/public/GalleryPage'
import ContactPage from './pages/public/ContactPage'
import ReviewLinkPage from './pages/public/ReviewLinkPage'
import NotFoundPage from './pages/public/NotFoundPage'
import BookingWizardPage from './pages/booking/BookingWizardPage'
import FindReservationPage from './pages/booking/FindReservationPage'
import TrackReservationPage from './pages/booking/TrackReservationPage'
import TripPage from './pages/booking/TripPage'
import TripTrackPage from './pages/booking/TripTrackPage'
import LoginPage from './pages/auth/LoginPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'

// The staff area is loaded only when a staff member opens it, so travelers download less.
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'))
const OverviewPage = lazy(() => import('./pages/admin/OverviewPage'))
const ReservationsPage = lazy(() => import('./pages/admin/ReservationsPage'))
const ReservationDetailPage = lazy(() => import('./pages/admin/ReservationDetailPage'))
const TripDetailPage = lazy(() => import('./pages/admin/TripDetailPage'))
const PaymentsPage = lazy(() => import('./pages/admin/PaymentsPage'))
const InquiriesPage = lazy(() => import('./pages/admin/InquiriesPage'))
const InquiryDetailPage = lazy(() => import('./pages/admin/InquiryDetailPage'))
const ReportsPage = lazy(() => import('./pages/admin/ReportsPage'))
const SchedulesPage = lazy(() => import('./pages/admin/SchedulesPage'))
const AdminToursPage = lazy(() => import('./pages/admin/ToursPage'))
const TourEditorPage = lazy(() => import('./pages/admin/TourEditorPage'))
const AdminDestinationsPage = lazy(() => import('./pages/admin/DestinationsPage'))
const DestinationEditorPage = lazy(() => import('./pages/admin/DestinationEditorPage'))
const CategoriesPage = lazy(() => import('./pages/admin/CategoriesPage'))
const CustomersPage = lazy(() => import('./pages/admin/CustomersPage'))
const CustomerDetailPage = lazy(() => import('./pages/admin/CustomerDetailPage'))
const GalleryAdminPage = lazy(() => import('./pages/admin/GalleryPage'))
const ReviewsPage = lazy(() => import('./pages/admin/ReviewsPage'))
const StaffPage = lazy(() => import('./pages/admin/StaffPage'))
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'))
const ProfilePage = lazy(() => import('./pages/admin/ProfilePage'))
const AdminNotFound = lazy(() => import('./pages/admin/AdminNotFound'))

const STAFF = ['ADMIN', 'STAFF']

/** Old /login links (bookmarks) go to the staff login, keeping ?next=. */
function LegacyLogin() {
  const { search } = useLocation()
  return <Navigate to={`/admin/login${search}`} replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<HomePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="tours" element={<ToursPage />} />
        <Route path="tours/:slug" element={<TourDetailPage />} />
        <Route path="vans" element={<ToursPage key="vans" kind="VAN" />} />
        <Route path="vans/:slug" element={<TourDetailPage />} />
        <Route path="destinations" element={<DestinationsPage />} />
        <Route path="destinations/:slug" element={<DestinationDetailPage />} />
        <Route path="gallery" element={<GalleryPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="privacy" element={<LegalPage kind="privacy" />} />
        <Route path="terms" element={<LegalPage kind="terms" />} />

        {/* Reservations: no account needed (paths match the links in emails). */}
        <Route path="book/:slug" element={<BookingWizardPage />} />
        <Route path="bookings/track" element={<FindReservationPage />} />
        <Route path="bookings/track/:referenceNo" element={<TrackReservationPage />} />
        <Route path="trip" element={<TripPage />} />
        <Route path="trips/:referenceNo" element={<TripTrackPage />} />
        {/* Hidden review page: no menu link; the admin gives the link to travelers. */}
        <Route path="review/:key" element={<ReviewLinkPage />} />

        {/* Staff login (travelers never log in). */}
        <Route element={<GuestOnly />}>
          <Route path="admin/login" element={<LoginPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        <Route path="login" element={<LegacyLogin />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Staff area: its own layout. The API checks the role again on every request. */}
      <Route
        path="admin"
        element={
          <RequireAuth roles={STAFF}>
            <Suspense fallback={<Loading className="min-h-screen" />}>
              <AdminLayout />
            </Suspense>
          </RequireAuth>
        }
      >
        <Route index element={<OverviewPage />} />
        <Route path="reservations" element={<ReservationsPage />} />
        <Route path="reservations/:id" element={<ReservationDetailPage />} />
        <Route path="trips/:id" element={<TripDetailPage />} />
        <Route path="schedules" element={<SchedulesPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/detail" element={<CustomerDetailPage />} />
        <Route path="tours" element={<AdminToursPage />} />
        <Route path="tours/new" element={<TourEditorPage />} />
        <Route path="tours/:id" element={<TourEditorPage />} />
        <Route path="vans" element={<AdminToursPage key="vans" kind="VAN" />} />
        <Route path="vans/new" element={<TourEditorPage key="new-van" kind="VAN" />} />
        <Route path="vans/:id" element={<TourEditorPage kind="VAN" />} />
        <Route path="destinations" element={<AdminDestinationsPage />} />
        <Route path="destinations/new" element={<DestinationEditorPage />} />
        <Route path="destinations/:id" element={<DestinationEditorPage />} />
        <Route path="categories" element={<CategoriesPage />} />
        <Route path="gallery" element={<GalleryAdminPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="staff" element={<RequireAuth roles={['ADMIN']}><StaffPage /></RequireAuth>} />
        <Route path="settings" element={<RequireAuth roles={['ADMIN']}><SettingsPage /></RequireAuth>} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="inquiries" element={<InquiriesPage />} />
        <Route path="inquiries/:id" element={<InquiryDetailPage />} />
        <Route path="reports" element={<RequireAuth roles={['ADMIN']}><ReportsPage /></RequireAuth>} />
        <Route path="*" element={<AdminNotFound />} />
      </Route>
    </Routes>
  )
}
