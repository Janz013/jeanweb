import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import Photo from '../../components/ui/Photo'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'

function Lightbox({ items, index, onClose, onMove }) {
  const item = items[index]
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onMove(1)
      if (e.key === 'ArrowLeft') onMove(-1)
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose, onMove])

  return (
    <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-50 flex items-center justify-center bg-brand-950/95 p-4" onClick={onClose}>
      <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Close" autoFocus>
        <X aria-hidden />
      </button>
      {items.length > 1 && (
        <>
          <button type="button" onClick={(e) => (e.stopPropagation(), onMove(-1))} className="absolute left-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:left-6" aria-label="Previous photo">
            <ChevronLeft aria-hidden />
          </button>
          <button type="button" onClick={(e) => (e.stopPropagation(), onMove(1))} className="absolute right-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:right-6" aria-label="Next photo">
            <ChevronRight aria-hidden />
          </button>
        </>
      )}
      <figure className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <Photo src={item.url} alt={item.altText || item.caption || ''} width={1600} className="max-h-[80vh] w-auto rounded-lg object-contain" />
        <figcaption className="mt-3 text-center text-sm text-brand-100">
          {item.caption || item.altText}
          <span className="block text-xs text-brand-300">{item.tourPackage?.title || item.destination?.name}</span>
        </figcaption>
      </figure>
    </div>
  )
}

export default function GalleryPage() {
  usePageTitle('Gallery')
  const [sp, setSp] = useSearchParams()
  const filter = sp.get('destination') ?? ''
  const { data, loading, error, reload } = useApi('/gallery', filter ? { destination: filter } : undefined)
  // Filter chips come from the unfiltered gallery so they do not disappear after choosing one.
  const { data: all } = useApi('/gallery')
  const [open, setOpen] = useState(null)
  const items = data?.items ?? []
  const groups = all?.groups?.destinations ?? []

  return (
    <>
      <PageHeader eyebrow="Gallery" title="Moments from our tours" subtitle="Photos from the Underground River and our other trips around Palawan." />
      <Container className="py-6 sm:py-12">
        {groups.length > 1 && (
          <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter by destination">
            {[{ slug: '', name: 'All' }, ...groups].map((g) => (
              <button
                key={g.slug || 'all'}
                type="button"
                aria-pressed={filter === g.slug}
                onClick={() => setSp(g.slug ? { destination: g.slug } : {})}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${filter === g.slug ? 'bg-brand-700 text-white' : 'bg-white text-brand-700 ring-1 ring-slate-200 hover:bg-brand-50'}`}
              >
                {g.name}
              </button>
            ))}
          </div>
        )}

        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading ? (
          <Loading />
        ) : items.length ? (
          <div className="columns-2 gap-3 md:columns-3 lg:columns-4">
            {items.map((img, i) => (
              <button key={`${img.source}-${img.id}`} type="button" onClick={() => setOpen(i)} className="mb-3 block w-full overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-sea-500">
                <Photo src={img.url} alt={img.altText || img.caption || ''} width={600} className="w-full transition duration-300 hover:scale-105" />
              </button>
            ))}
          </div>
        ) : (
          <EmptyState icon={Images} title="Photos coming soon">
            We are putting together photos from our tours. Follow our Facebook page for the latest trips.
          </EmptyState>
        )}
      </Container>
      {open !== null && items[open] && (
        <Lightbox items={items} index={open} onClose={() => setOpen(null)} onMove={(d) => setOpen((o) => (o + d + items.length) % items.length)} />
      )}
    </>
  )
}
