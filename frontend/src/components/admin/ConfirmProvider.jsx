import { useCallback, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { ConfirmContext } from '../../context/confirm'
import { Btn, Modal } from './ui'

/**
 * A clear "are you sure?" dialog with specific buttons ("Delete photo" / "Keep it"), danger-red for
 * destructive actions. Focus starts on the safe choice; Escape or the backdrop counts as "keep".
 */
export default function ConfirmProvider({ children }) {
  const [ask, setAsk] = useState(null) // { title, message, confirmLabel, cancelLabel, tone }
  const resolver = useRef(null)
  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        resolver.current = resolve
        setAsk(opts)
      }),
    [],
  )
  const answer = (yes) => {
    resolver.current?.(yes)
    resolver.current = null
    setAsk(null)
  }
  const danger = (ask?.tone ?? 'danger') === 'danger'
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {ask && (
        <Modal
          title={ask.title}
          size="sm"
          onClose={() => answer(false)}
          footer={
            <>
              <Btn variant="outline" onClick={() => answer(false)}>
                {ask.cancelLabel ?? 'Keep it'}
              </Btn>
              <Btn variant={danger ? 'dangerSolid' : 'primary'} onClick={() => answer(true)}>
                {ask.confirmLabel ?? 'Delete'}
              </Btn>
            </>
          }
        >
          <div className="flex items-start gap-3">
            {danger && (
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-600">
                <AlertTriangle size={20} aria-hidden />
              </span>
            )}
            <p className="pt-1 text-sm text-slate-600">{ask.message}</p>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}
