import { defaultPrivacyPolicy, defaultTerms, headingId, parseLegalText } from './legal'

describe('legal texts', () => {
  it('parses headings, paragraphs and bullet lists', () => {
    const blocks = parseLegalText('Intro line one\nline two\n\n## What we collect\n- Name\n- Email\nAfter the list.')
    expect(blocks).toEqual([
      { type: 'p', text: 'Intro line one line two' },
      { type: 'h', text: 'What we collect' },
      { type: 'ul', items: ['Name', 'Email'] },
      { type: 'p', text: 'After the list.' },
    ])
    expect(headingId('Who we share it with')).toBe('sec-who-we-share-it-with')
  })

  it('fills the drafts with the business details and retention period', () => {
    const settings = { company: { name: 'Travel and Tours', email: 'hello@example.com', address: 'Rizal Ave' }, legal: { privacyEmail: 'privacy@example.com', retentionYears: 3 } }
    const privacy = defaultPrivacyPolicy(settings)
    expect(privacy).toContain('Travel and Tours')
    expect(privacy).toContain('privacy@example.com')
    expect(privacy).toContain('for 3 years after your tour')
    expect(privacy).toContain('Data Privacy Act of 2012')
    expect(defaultTerms(settings)).toContain('No payment is taken on this website')
    expect(defaultPrivacyPolicy({ legal: { retentionYears: 1 } })).toContain('for 1 year after')
    // The city is not repeated when the address already has it.
    const pp = defaultPrivacyPolicy({ company: { name: 'X', address: 'Puerto Princesa City, Palawan, Philippines', city: 'Puerto Princesa City', country: 'Philippines' } })
    expect(pp).toContain('X, Puerto Princesa City, Palawan, Philippines. For any')
  })
})
