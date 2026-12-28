import { describe, expect, it } from 'vitest'
import { chatLinks, intlDigits } from './chat'

describe('chat links', () => {
  it('normalises Philippine numbers', () => {
    expect(intlDigits('0917 123 4567')).toBe('639171234567')
    expect(intlDigits('+63 917-123-4567')).toBe('639171234567')
    expect(intlDigits('')).toBe('')
  })
  it('builds Messenger, WhatsApp and Viber links; skips unsafe or empty ones', () => {
    expect(chatLinks({ messenger: 'https://m.me/travel', whatsapp: '09171234567', viber: '+639171234567' }).map((l) => l.href)).toEqual(['https://m.me/travel', 'https://api.whatsapp.com/send?phone=639171234567', 'viber://chat?number=%2B639171234567'])
    expect(chatLinks({ messenger: 'javascript:alert(1)' })).toEqual([])
    expect(chatLinks(undefined)).toEqual([])
  })
})
