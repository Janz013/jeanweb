import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import Container from '../../components/ui/Container'
import LookupForm from '../../components/booking/LookupForm'
import usePageTitle from '../../hooks/usePageTitle'

/** /bookings/track: travelers who lost their link ask for a new one. No account needed. */
export default function FindReservationPage() {
  usePageTitle('Track your reservation')
  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 text-center">
          <Search className="mx-auto mb-3 text-sea-500" size={36} aria-hidden />
          <h1 className="text-3xl font-extrabold">Track your reservation</h1>
          <p className="mt-2 text-slate-600">
            Open the private link in your confirmation email to see your reservation. Lost it? Enter your reference number and email and we will send a new link.
          </p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          <LookupForm />
        </div>
        <p className="mt-6 text-center text-sm text-slate-500">
          No reservation yet?{' '}
          <Link to="/tours" className="font-semibold text-sea-700 hover:underline">
            Browse our tours
          </Link>
        </p>
      </div>
    </Container>
  )
}
