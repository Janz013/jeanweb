import { SearchX } from 'lucide-react'
import { BtnLink } from '../../components/admin/ui'
import usePageTitle from '../../hooks/usePageTitle'

export default function AdminNotFound({ what }) {
  usePageTitle('Not found')
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <SearchX className="mb-3 text-slate-400" size={40} aria-hidden />
      <h1 className="text-2xl font-extrabold">{what ? `This ${what} was not found` : 'Page not found'}</h1>
      <p className="mt-2 text-slate-600">{what ? 'It may have been deleted, or the link is wrong.' : 'This admin page does not exist.'}</p>
      <BtnLink to="/admin" className="mt-5">
        Back to overview
      </BtnLink>
    </div>
  )
}
