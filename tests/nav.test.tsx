// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Nav } from '../src/components/Nav'
import { Fab } from '../src/components/Fab'

afterEach(cleanup)

it('shows four labeled tabs and marks the active one', () => {
  render(<Nav active="habits" onChange={() => {}} />)
  for (const n of ['Today', 'Habits', 'Progress', 'You']) expect(screen.getByRole('button', { name: n })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Habits' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('button', { name: 'Today' }).getAttribute('aria-current')).toBeNull()
})

it('changes tab on tap', () => {
  const on = vi.fn()
  render(<Nav active="today" onChange={on} />)
  fireEvent.click(screen.getByRole('button', { name: 'Progress' }))
  expect(on).toHaveBeenCalledWith('progress')
})

it('hides the Add button from keyboard and screen readers when scrolled away', () => {
  const { rerender, container } = render(<Fab hidden={false} open={false} side="right" onClick={() => {}} />)
  const shown = screen.getByRole('button', { name: 'Add habit' })
  expect(shown.getAttribute('tabindex')).toBe('0')
  rerender(<Fab hidden open={false} side="right" onClick={() => {}} />)
  const hidden = container.querySelector('button')!
  expect(hidden.getAttribute('tabindex')).toBe('-1')
  expect(hidden.getAttribute('aria-hidden')).toBe('true')
})

it('puts the Add button on the chosen side', () => {
  const { rerender } = render(<Fab hidden={false} open={false} side="left" onClick={() => {}} />)
  expect(screen.getByRole('button', { name: 'Add habit' }).className).toContain('left-')
  rerender(<Fab hidden={false} open={false} side="right" onClick={() => {}} />)
  expect(screen.getByRole('button', { name: 'Add habit' }).className).toContain('right-')
})
