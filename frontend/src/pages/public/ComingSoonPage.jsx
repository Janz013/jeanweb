import { Hammer } from 'lucide-react'
import Container from '../../components/ui/Container'
import Button from '../../components/ui/Button'
import usePageTitle from '../../hooks/usePageTitle'

/** Placeholder for pages built in later phases (login, booking wizard, tracking). */
export default function ComingSoonPage({ title }) {
  usePageTitle(title)
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <Hammer className="mb-4 text-sea-500" size={44} aria-hidden />
      <h1 className="text-3xl font-extrabold">{title}</h1>
      <p className="mt-3 max-w-md text-slate-600">This page is being built. In the meantime, you can browse our tours or send us a message.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button to="/tours">Browse tours</Button>
        <Button to="/contact" variant="outline">
          Contact us
        </Button>
      </div>
    </Container>
  )
}
