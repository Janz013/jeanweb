/** Calendar dates as "YYYY-MM-DD" strings in the business timezone (Asia/Manila). */
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' })

export function todayYmd(now = new Date()) {
  return fmt.format(now)
}

export function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}
