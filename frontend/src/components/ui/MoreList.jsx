import { useId, useState } from 'react'
import { MoreButton } from './ReadMore'

/**
 * A long list: phones show the first few items and a "Show all" button; from tablets up it is all there.
 * It never folds away a single item (the button would take as much room).
 */
export default function MoreList({ items, limit = 4, noun = 'items', as: Tag = 'ul', className = '', itemClass = '', children }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const folds = items.length > limit + 1
  return (
    <>
      <Tag id={id} className={className}>
        {items.map((item, i) => (
          <li key={item.id ?? i} className={`${itemClass} ${folds && !open && i >= limit ? 'max-sm:hidden' : ''}`}>
            {children(item)}
          </li>
        ))}
      </Tag>
      {folds && <MoreButton open={open} onToggle={() => setOpen((v) => !v)} controls={id} more={`Show all ${items.length} ${noun}`} />}
    </>
  )
}
