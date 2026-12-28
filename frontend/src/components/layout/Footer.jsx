import { AGENCY_NAME } from '../../lib/brand'
import { Link } from 'react-router-dom'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import Container from '../ui/Container'
import FacebookIcon from '../ui/FacebookIcon'
import { useSettings } from '../../context/settings'
import { useAuth } from '../../context/auth'
import { NAV_LINKS } from '../../lib/navigation'

export default function Footer() {
  const { settings } = useSettings()
  const { user } = useAuth()
  const company = settings?.company ?? {}
  const facebook = settings?.social?.facebook
  const legal = settings?.legal ?? {}
  const businessName = legal.businessName || company.name || AGENCY_NAME
  // Who runs this website (Internet Transactions Act): registered name, registration and accreditation numbers.
  const registration = [legal.registrationNo, legal.dotAccreditationNo && `DOT accreditation ${legal.dotAccreditationNo}`].filter(Boolean).join(' · ')

  return (
    <footer className="relative mt-auto overflow-hidden rounded-t-[2rem] bg-brand-900 text-brand-100 sm:rounded-t-[3.5rem]">
      <div className="h-1.5 bg-gradient-to-r from-accent-300 via-accent-600 to-brand-500" />
      {/* Phones: the two link lists sit side by side, so the footer is half as long */}
      <Container className="grid grid-cols-2 gap-x-6 gap-y-6 py-8 sm:gap-y-10 sm:py-12 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1">
          <div className="flex items-center gap-3 lg:block">
            <img src="/brand/logo-badge.webp" alt="" className="h-14 w-14 shrink-0 sm:h-16 sm:w-16 lg:mb-4 lg:h-28 lg:w-28" />
            <p className="font-display font-bold text-white sm:text-lg">{company.name || AGENCY_NAME}</p>
          </div>
          {company.tagline && <p className="mt-1 text-sm">{company.tagline}</p>}
          <p className="mt-3 text-sm text-brand-200">Save your spot here, then settle with our team. This website does not take payments.</p>
        </div>

        <div>
          <p className="mb-2 font-display font-semibold text-white sm:mb-3">Explore</p>
          <ul className="text-sm sm:space-y-1">
            {NAV_LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="inline-block py-1 hover:text-sea-300">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-2 font-display font-semibold text-white sm:mb-3">Bookings</p>
          <ul className="text-sm sm:space-y-1">
            <li><Link to="/tours" className="inline-block py-1 hover:text-sea-300">Reserve a tour</Link></li>
            <li><Link to="/vans" className="inline-block py-1 hover:text-sea-300">Book a van transfer</Link></li>
            <li><Link to="/bookings/track" className="inline-block py-1 hover:text-sea-300">Track my reservation</Link></li>
            <li><Link to="/about#policies" className="inline-block py-1 hover:text-sea-300">Cancellation policy</Link></li>
            <li><Link to="/terms" className="inline-block py-1 hover:text-sea-300">Terms of Booking</Link></li>
            <li><Link to="/privacy" className="inline-block py-1 hover:text-sea-300">Privacy Policy</Link></li>
          </ul>
        </div>

        <div className="col-span-2 lg:col-span-1">
          <p className="mb-2 font-display font-semibold text-white sm:mb-3">Contact</p>
          <ul className="space-y-2 text-sm sm:space-y-3">
            {company.address && (
              <li className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-sea-300" aria-hidden /> {company.address}</li>
            )}
            {company.email && (
              <li className="flex gap-2">
                <Mail size={16} className="mt-0.5 shrink-0 text-sea-300" aria-hidden />
                <a href={`mailto:${company.email}`} className="hover:text-sea-300">
                  {/* Allow the long address to wrap at the @ instead of mid-word. */}
                  {company.email.split('@')[0]}
                  <wbr />@{company.email.split('@')[1]}
                </a>
              </li>
            )}
            {company.phone && (
              <li className="flex gap-2">
                <Phone size={16} className="mt-0.5 shrink-0 text-sea-300" aria-hidden />
                <a href={`tel:${company.phone.replace(/\s+/g, '')}`} className="hover:text-sea-300">{company.phone}</a>
              </li>
            )}
            {company.businessHours && (
              <li className="flex gap-2"><Clock size={16} className="mt-0.5 shrink-0 text-sea-300" aria-hidden /> {company.businessHours}</li>
            )}
            {facebook && (
              <li>
                <a href={facebook} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:text-sea-300">
                  <FacebookIcon size={16} /> Facebook page
                </a>
              </li>
            )}
          </ul>
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-wrap items-center justify-between gap-2 py-4 text-xs sm:py-5 text-brand-300">
          <span>
            © {new Date().getFullYear()} {businessName}. All rights reserved.
            {registration && <span className="block sm:inline sm:before:mx-2 sm:before:content-['·']">{registration}</span>}
          </span>
          <span className="flex gap-1 sm:gap-4">
            <Link to="/terms" className="-my-2 px-2 py-2 hover:text-sea-300 sm:mx-0 sm:px-0">Terms</Link>
            <Link to="/privacy" className="-my-2 px-2 py-2 hover:text-sea-300 sm:mx-0 sm:px-0">Privacy</Link>
          <Link to={user ? '/admin' : '/admin/login'} className="-my-2 px-2 py-2 hover:text-sea-300 sm:px-0">
            {user ? 'Admin dashboard' : 'Staff login'}
          </Link>
          </span>
        </Container>
      </div>
    </footer>
  )
}
