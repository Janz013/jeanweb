import { describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openEditorSections } from '../../lib/editorSections'
import { Section } from './editor'

const toggle = (name) => screen.getByRole('button', { name })

describe('editor sections on phones', () => {
  it('open and close by their title, keeping the fields in the form', async () => {
    const user = userEvent.setup()
    render(
      <Section title="Photos">
        <input aria-label="Caption" />
      </Section>,
    )
    expect(toggle('Photos: open')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByLabelText('Caption')).toBeInTheDocument()
    await user.click(toggle('Photos: open'))
    expect(toggle('Photos: close')).toHaveAttribute('aria-expanded', 'true')
    await user.click(toggle('Photos: close'))
    expect(toggle('Photos: open')).toBeInTheDocument()
  })

  it('all open when saving finds a mistake, so the field can be seen', () => {
    render(
      <>
        <Section title="Basics" startOpen>a</Section>
        <Section title="Price">b</Section>
      </>,
    )
    expect(toggle('Basics: close')).toBeInTheDocument()
    act(() => openEditorSections())
    expect(toggle('Price: close')).toBeInTheDocument()
  })
})
