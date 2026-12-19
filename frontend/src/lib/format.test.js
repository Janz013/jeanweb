import { describe, expect, it } from 'vitest'
import { duration, formatBytes, formatDate, formatTime, imageUrl, lines, parseYmd, peso } from './format'
import { addDaysYmd, todayYmd } from './dates'

describe('format helpers', () => {
  it('formats pesos without trailing zeros', () => {
    expect(peso('2500.00')).toBe('₱2,500')
    expect(peso('1234.5')).toBe('₱1,234.50')
    expect(peso(undefined)).toBe('')
  })

  it('parses YYYY-MM-DD as a local date (no UTC off-by-one)', () => {
    const d = parseYmd('2026-12-16')
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 16])
    expect(formatDate('2026-12-16')).toMatch(/Dec 16, 2026/)
  })

  it('formats 24h times as 12h', () => {
    expect(formatTime('07:00')).toBe('7:00 AM')
    expect(formatTime('12:30')).toBe('12:30 PM')
    expect(formatTime('00:05')).toBe('12:05 AM')
    expect(formatTime(null)).toBe('')
  })

  it('describes durations', () => {
    expect(duration(1, 0)).toBe('Day tour')
    expect(duration(3, 2)).toBe('3 days / 2 nights')
    expect(duration(2, 1)).toBe('2 days / 1 night')
  })

  it('adds Cloudinary transformations only to Cloudinary URLs', () => {
    expect(imageUrl('https://res.cloudinary.com/demo/image/upload/v1/a.jpg', 640)).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640,c_limit/v1/a.jpg')
    expect(imageUrl('/brand/logo.jpg', 640)).toBe('/brand/logo.jpg')
    expect(imageUrl(null)).toBe(null)
  })

  it('splits multi-line text into trimmed lines', () => {
    expect(lines(' Bring ID \r\n\n Wear sandals ')).toEqual(['Bring ID', 'Wear sandals'])
    expect(lines(null)).toEqual([])
  })
})

describe('business dates (Asia/Manila)', () => {
  it('uses Manila time for "today"', () => {
    // 17:00 UTC on Dec 14 is already Dec 15 in Manila (UTC+8).
    expect(todayYmd(new Date('2026-12-14T17:00:00Z'))).toBe('2026-12-15')
    expect(todayYmd(new Date('2026-12-14T15:00:00Z'))).toBe('2026-12-14')
  })

  it('adds days across month and year boundaries', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysYmd('2028-02-28', 1)).toBe('2028-02-29')
  })
})

describe('formatBytes', () => {
  it('shows sizes in friendly units', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB')
    expect(formatBytes(5 * 1024 ** 3)).toBe('5 GB')
  })
})
