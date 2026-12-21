const MARK = /^\s*[•\-*–]\s*/

/**
 * Turns lines of policy text into blocks. Lines that start with a bullet (•, -, *) become list items;
 * other lines become paragraphs, or headings when `headings` is set (used when staff mix headings and bullets).
 */
function policyBlocks(lines, { headings = false } = {}) {
  const blocks = []
  for (const raw of lines) {
    const text = String(raw ?? '').trim()
    if (!text) continue
    if (MARK.test(text)) {
      const item = text.replace(MARK, '')
      const last = blocks[blocks.length - 1]
      if (last?.type === 'list') last.items.push(item)
      else blocks.push({ type: 'list', items: [item] })
    } else {
      blocks.push({ type: headings ? 'heading' : 'para', text })
    }
  }
  return blocks
}

function Blocks({ blocks, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((b, i) =>
        b.type === 'list' ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ul>
        ) : b.type === 'heading' ? (
          <p key={i} className="pt-1 font-semibold">{b.text}</p>
        ) : (
          <p key={i} className="whitespace-pre-line">{b.text}</p>
        ),
      )}
    </div>
  )
}

/** The cancellation and refund policy from Website Settings: summary, refund cases and notes, keeping the staff's lines and headings. */
export default function PolicyText({ policy, summaryClass = 'font-semibold', casesClass = '', notesClass = 'text-sm opacity-90', fallback }) {
  const summary = String(policy?.summary || fallback || '')
  const cases = (policy?.refundableCases ?? []).filter((c) => String(c ?? '').trim())
  // A list where some lines start with a bullet uses the other lines as headings; otherwise every line is an item.
  const mixed = cases.some((c) => MARK.test(String(c)))
  const caseBlocks = mixed ? policyBlocks(cases, { headings: true }) : cases.length ? [{ type: 'list', items: cases.map((c) => String(c).trim()) }] : []
  return (
    <>
      {summary && <Blocks blocks={policyBlocks(summary.split(/\r?\n/))} className={summaryClass} />}
      {caseBlocks.length > 0 && <Blocks blocks={caseBlocks} className={`mt-3 ${casesClass}`} />}
      {policy?.notes && <p className={`mt-3 whitespace-pre-line ${notesClass}`}>{policy.notes}</p>}
    </>
  )
}
