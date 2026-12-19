import { Compass } from 'lucide-react'
import Container from '../../components/ui/Container'
import Button from '../../components/ui/Button'
import usePageTitle from '../../hooks/usePageTitle'

export default function NotFoundPage({ what = 'page' }) {
  usePageTitle('Not found')
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <Compass className="mb-4 text-sea-500" size={48} aria-hidden />
      <h1 className="text-3xl font-extrabold">We couldn't find that {what}</h1>
      <p className="mt-3 max-w-md text-slate-600">It may have been moved or is no longer available.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button to="/tours">Browse tours</Button>
        <Button to="/" variant="outline">
          Go home
        </Button>
      </div>
    </Container>
  )
}
