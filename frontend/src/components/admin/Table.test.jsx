import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link } from 'react-router-dom'
import { renderAt, Route } from '../../test/renderWithRouter'
import { Btn, Table } from './ui'

const location = () => screen.getByTestId('location').textContent

describe('admin Table rows', () => {
  it('opens the row link when any part of the row is clicked', async () => {
    const user = userEvent.setup()
    renderAt(
      '/admin/tours',
      <Route
        path="*"
        element={
          <Table head={['Tour', 'Price']}>
            <tr>
              <td><Link to="/admin/tours/4">El Nido</Link></td>
              <td>₱2,500</td>
            </tr>
          </Table>
        }
      />,
    )
    await user.click(screen.getByText('₱2,500'))
    expect(location()).toBe('/admin/tours/4')
  })

  it('uses the marked action (e.g. Edit) and leaves other buttons alone', async () => {
    const user = userEvent.setup()
    const edit = vi.fn()
    const other = vi.fn()
    renderAt(
      '/admin/categories',
      <Route
        path="*"
        element={
          <Table head={['Name', '']}>
            <tr>
              <td>Beach tours</td>
              <td>
                <Btn onClick={other}>Hide</Btn>
                <Btn data-row-action onClick={edit}>Edit</Btn>
              </td>
            </tr>
          </Table>
        }
      />,
    )
    await user.click(screen.getByText('Beach tours'))
    expect(edit).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Hide' }))
    expect(other).toHaveBeenCalledTimes(1)
    expect(edit).toHaveBeenCalledTimes(1)
  })
})
