import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ConfirmProvider from './ConfirmProvider'
import { NoResults } from './ui'
import { useConfirm } from '../../context/confirm'

function DeleteButton() {
  const confirm = useConfirm()
  const [result, setResult] = useState('')
  const ask = async () => setResult((await confirm({ title: 'Delete this photo?', message: 'It is removed from the website.', confirmLabel: 'Delete photo' })) ? 'deleted' : 'kept')
  return (
    <>
      <button type="button" onClick={ask}>Delete</button>
      <p>{result}</p>
    </>
  )
}

describe('ConfirmProvider', () => {
  it('asks with specific buttons, starts on the safe choice, and answers', async () => {
    const user = userEvent.setup()
    render(<ConfirmProvider><DeleteButton /></ConfirmProvider>)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete this photo?' })
    expect(dialog).toHaveTextContent('It is removed from the website.')
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.getByText('kept')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete photo' }))
    expect(screen.getByText('deleted')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

function Address() {
  return <p data-testid="address">{useLocation().search}</p>
}

describe('NoResults', () => {
  it('offers to clear the search and filters, keeping the tab', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/admin/payments?tab=due&q=zz&status=PAID']}>
        <NoResults>Nothing found.</NoResults>
        <Address />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: /Clear search and filters/ }))
    expect(screen.getByTestId('address')).toHaveTextContent('?tab=due')
    expect(screen.queryByRole('button', { name: /Clear/ })).not.toBeInTheDocument()
  })
})
