/** Badge tones and labels for catalogue / schedule / review statuses in the admin area. */
export const STATUS_TONE = { ACTIVE: 'green', INACTIVE: 'amber', ARCHIVED: 'slate', OPEN: 'green', CLOSED: 'amber', CANCELLED: 'slate', COMPLETED: 'brand', PENDING: 'amber', APPROVED: 'green', HIDDEN: 'slate' }

export const titleCase = (s) => String(s ?? '').charAt(0) + String(s ?? '').slice(1).toLowerCase().replace(/_/g, ' ')

export const CATALOGUE_STATUSES = ['ACTIVE', 'INACTIVE', 'ARCHIVED'].map((v) => ({ value: v, label: titleCase(v) }))

/** Contact-form inquiries. */
export const INQUIRY_STATUS = {
  NEW: { label: 'New', tone: 'amber' },
  IN_PROGRESS: { label: 'In progress', tone: 'brand' },
  RESOLVED: { label: 'Resolved', tone: 'green' },
}
