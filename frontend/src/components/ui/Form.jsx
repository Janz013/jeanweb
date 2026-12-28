import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { inputCls } from './inputCls'

export function Field({ label, htmlFor, error, optional, hint, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label} {optional && <span className="font-normal text-slate-400">(optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${htmlFor}-hint`} className="mt-1 text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

/** Password input with a show/hide toggle. Pass react-hook-form's register(...) spread as props. */
export function PasswordInput({ id, invalid, ...props }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input id={id} type={visible ? 'text' : 'password'} className={`${inputCls(invalid)} pr-11`} aria-invalid={invalid || undefined} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-brand-700"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={id}
      >
        {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </div>
  )
}

export function FormAlert({ children, tone = 'error' }) {
  if (!children) return null
  const cls = tone === 'success' ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : 'bg-rose-50 text-rose-800 ring-rose-200'
  return (
    <p className={`rounded-lg p-3 text-sm ring-1 ${cls}`} role={tone === 'success' ? 'status' : 'alert'}>
      {children}
    </p>
  )
}
