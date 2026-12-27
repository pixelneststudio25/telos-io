// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { D, dataWith, doneLogs, habit } from './helpers'

afterEach(cleanup)
const show = (data = dataWith()) => render(<ProgressScreen goTo={() => {}} data={data} today={D.fri} />)

describe('Badges on Progress', () => {
  it('shows the medals still to chase before the first one is earned', () => {
    show(dataWith({ habits: [habit({ createdAt: D.thu })], logs: [] }))
    expect(screen.queryByTestId('badge-earned')).toBeNull()
    expect(screen.getAllByTestId('badge-locked')).toHaveLength(6)
  })

  it('shows what is earned and teases only the next one', () => {
    show(dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.tue) }))
    const card = screen.getByTestId('progress-badges')
    expect(within(card).getAllByTestId('badge-earned').map((b) => b.getAttribute('data-badge'))).toEqual(['first-perfect-day'])
    const next = within(card).getAllByTestId('badge-next')
    expect(next).toHaveLength(1)
    expect(next[0].getAttribute('data-badge')).toBe('first-perfect-week')
    expect(within(card).getByText('First perfect day')).toBeTruthy()
  })

  it('lets an earned badge be shared again', () => {
    show(dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.tue) }))
    fireEvent.click(within(screen.getByTestId('badge-earned')).getByRole('button'))
    expect(screen.getByRole('dialog', { name: 'First perfect day' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy()
  })

  it('shows how far along the streak badges are', () => {
    show(dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.tue) }))
    expect(screen.getByText('2 of 7 days')).toBeTruthy()
    expect(screen.getByText('2 of 100 days')).toBeTruthy()
  })
})
