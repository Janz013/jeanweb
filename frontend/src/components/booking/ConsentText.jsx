import { Link } from 'react-router-dom'

const linkClass = 'font-semibold text-sea-700 underline underline-offset-2 hover:text-sea-800'

/** "…the Terms of Booking, the cancellation and refund policy, and the Privacy Policy." Opens in a new tab so the form is kept. */
export default function ConsentText({ lead }) {
  return (
    <span>
      {lead} I agree to the{' '}
      <Link to="/terms" target="_blank" rel="noopener" className={linkClass}>Terms of Booking</Link>, the cancellation and refund policy, and the{' '}
      <Link to="/privacy" target="_blank" rel="noopener" className={linkClass}>Privacy Policy</Link>, including how my details are used to arrange my tour.
    </span>
  )
}
