import { Link } from 'react-router-dom'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import { Loading } from '../../components/ui/States'
import { useSettings } from '../../context/settings'
import usePageTitle from '../../hooks/usePageTitle'
import { formatDate } from '../../lib/format'
import { defaultPrivacyPolicy, defaultTerms, headingId, parseLegalText } from '../../lib/legal'

const PAGES = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'What we collect when you reserve a tour, why, and your rights under the Data Privacy Act.',
    text: (s) => s?.legal?.privacyPolicy?.trim() || defaultPrivacyPolicy(s),
    updated: (s) => s?.legal?.privacyUpdatedOn,
    other: { to: '/terms', label: 'Terms of Booking' },
  },
  terms: {
    title: 'Terms of Booking',
    subtitle: 'The terms that apply to every reservation made on this website.',
    text: (s) => s?.legal?.terms?.trim() || defaultTerms(s),
    updated: (s) => s?.legal?.termsUpdatedOn,
    other: { to: '/privacy', label: 'Privacy Policy' },
  },
}

/** /privacy and /terms: text written in Settings → Legal, or the built-in draft. */
export default function LegalPage({ kind }) {
  const page = PAGES[kind]
  usePageTitle(page.title)
  const { settings, loading } = useSettings()
  const blocks = loading ? [] : parseLegalText(page.text(settings))
  const headings = blocks.filter((b) => b.type === 'h')
  const updated = page.updated(settings)

  return (
    <>
      <PageHeader eyebrow="Legal" title={page.title} subtitle={page.subtitle} />
      {loading ? (
        <Loading />
      ) : (
        <Container className="grid grid-cols-1 gap-10 py-6 sm:py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
          {headings.length > 2 && (
            <nav aria-label="On this page" className="hidden lg:block">
              <div className="sticky top-24 space-y-1 text-sm">
                <p className="mb-2 font-semibold text-brand-900">On this page</p>
                {headings.map((h) => (
                  <a key={h.text} href={`#${headingId(h.text)}`} className="block rounded-md px-2 py-1 text-slate-600 hover:bg-sea-50 hover:text-sea-800">
                    {h.text}
                  </a>
                ))}
              </div>
            </nav>
          )}
          {/* On phones the text uses the full width (no box around it); a box from tablets up. */}
          <article className="max-w-3xl break-words sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-white sm:p-10 sm:shadow-sm lg:col-start-2">
            {updated && <p className="mb-6 text-sm text-slate-500">Last updated {formatDate(updated, { month: 'long', day: 'numeric', year: 'numeric' })}</p>}
            <div className="space-y-4 leading-relaxed text-slate-700">
              {blocks.map((b, i) =>
                b.type === 'h' ? (
                  <h2 key={i} id={headingId(b.text)} className="scroll-mt-24 pt-4 font-display text-xl font-bold text-brand-900">
                    {b.text}
                  </h2>
                ) : b.type === 'ul' ? (
                  <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-sea-500 sm:pl-6">
                    {b.items.map((it, j) => (
                      <li key={j}>{it}</li>
                    ))}
                  </ul>
                ) : (
                  <p key={i}>{b.text}</p>
                )
              )}
            </div>
            <p className="mt-8 border-t border-slate-200 pt-6 text-sm text-slate-500 sm:mt-10 sm:border-slate-100">
              See also our <Link to={page.other.to} className="font-semibold text-sea-700 hover:underline">{page.other.label}</Link> and the{' '}
              <Link to="/about#policies" className="font-semibold text-sea-700 hover:underline">cancellation and refund policy</Link>.
            </p>
          </article>
        </Container>
      )}
    </>
  )
}
