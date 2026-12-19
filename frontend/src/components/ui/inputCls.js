/** Shared text-input classes; red border when invalid. */
export const inputCls = (invalid) =>
  `w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
    invalid ? 'border-accent-500 focus:ring-accent-100' : 'border-slate-200 focus:border-sea-400 focus:ring-sea-100'
  }`
