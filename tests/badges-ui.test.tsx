// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { D, dataWith, doneLogs, habit } from './helpers'

afterEach(cleanup)
const show = (data = dataWith()) => render(<ProgressScreen goTo={() => {}} data={data} today={D.fri} />)

describe('Badges on Progress', () => {
  it('stays hidden until the first badge is earned', () => {
    show(dataWith({ habits: [habit({ createdAt: D.thu })], logs: [] }))
    expect(screen.queryByTestId('progress-badges')).toBeNull()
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
})
