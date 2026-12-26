import { MessagesSquare } from 'lucide-react'
import usePageTitle from '../../hooks/usePageTitle'
import { AdminHeader } from '../../components/admin/ui'
import InquiryList from '../../components/admin/inquiries/InquiryList'

/**
 * The inquiry inbox, like a messenger: conversations on the left; open one to read and reply on the
 * right (on a phone the list fills the screen and a conversation opens on its own page).
 */
export default function InquiriesPage() {
  usePageTitle('Inquiries')
  return (
    <>
      <AdminHeader title="Inquiries" subtitle="Messages sent from the website's contact form. Open one to reply by email, assign it, or mark it resolved." />
      <div className="admin-card overflow-hidden lg:grid lg:h-[calc(100dvh-7rem)] lg:grid-cols-[340px_1fr]">
        <InquiryList className="lg:border-r lg:border-slate-200" />
        <div className="hidden flex-col items-center justify-center gap-2 bg-slate-50 p-8 text-center lg:flex">
          <MessagesSquare size={36} className="text-slate-300" aria-hidden />
          <p className="font-medium text-slate-700">Choose a conversation</p>
          <p className="max-w-xs text-sm text-slate-500">Pick a message on the left to read it and reply. Replies are emailed to the person.</p>
        </div>
      </div>
    </>
  )
}
