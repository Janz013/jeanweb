import { createContext, useContext } from 'react'

/**
 * Asks before a destructive action: `if (!(await confirm({ title, message, confirmLabel }))) return`.
 * Inside the admin it is a branded dialog (see ConfirmProvider); elsewhere the browser's own box.
 */
export const ConfirmContext = createContext(async ({ title, message }) => window.confirm([title, message].filter(Boolean).join('\n\n')))

export function useConfirm() {
  return useContext(ConfirmContext)
}
