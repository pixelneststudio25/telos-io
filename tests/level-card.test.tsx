// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LevelCard } from '../src/app/progress/LevelCard'
import type { Settings } from '../src/domain/types'
import { dataWith, doneLogs, habit, span } from './helpers'

afterEach(cleanup)

const nov = (n: number) => span('2026-11-01', `2026-11-${String(n).padStart(2, '0')}`)
const data = (done: number, settings: Partial<Settings> = {}) => {
  const base = dataWith({ habits: [habit({ id: 'a' })], logs: done ? doneLogs('a', ...nov(done)) : [] })
  return { ...base, settings: { ...base.settings, ...settings } }
}

describe('the level card on Progress', () => {
  it('stays hidden until level 1', () => {
    render(<LevelCard data={data(9)} />)
    expect(screen.queryByTestId('progress-level')).toBeNull()
  })
  it('stays hidden in Quiet reward style, whatever the level', () => {
    render(<LevelCard data={data(30, { reward: 'quiet' })} />)
    expect(screen.queryByTestId('progress-level')).toBeNull()
  })
  it('shows the level, the progress to the next one and what counts', () => {
    render(<LevelCard data={data(15, { reward: 'balanced' })} />)
    expect(screen.getByTestId('level-chip').textContent).toBe('Level1')
    expect(screen.getByTestId('level-progress').textContent).toBe('5 of 20 to level 2')
    expect(screen.getByRole('progressbar', { name: '5 of 20 to level 2' }).getAttribute('aria-valuenow')).toBe('25')
    expect(screen.getByText('Every completed habit counts. Skips and Shields don’t.')).toBeTruthy()
  })
  it('rolls the number in Full and shows it plainly in Balanced', () => {
    render(<LevelCard data={data(15, { reward: 'full' })} />)
    expect(screen.getByTestId('level-chip').querySelector('.sr-only')?.textContent).toBe('1')
    cleanup()
    render(<LevelCard data={data(15, { reward: 'balanced' })} />)
    expect(screen.getByTestId('level-chip').querySelector('.sr-only')).toBeNull()
  })
  it('draws the Full number at its final value, with no roll on first draw', () => {
    render(<LevelCard data={data(35, { reward: 'full' })} />)
    expect(screen.getByTestId('level-chip').querySelector('.sr-only')?.textContent).toBe('2')
    const column = screen.getByTestId('level-chip').querySelector('[aria-hidden="true"] .block') as HTMLElement
    expect(column.getAttribute('style') ?? '').toContain('-20%')
  })
  it('keeps the level already shown after logs are deleted', () => {
    const d = data(0, { reward: 'balanced', rewards: { badgesSeen: [], levelSeen: 2 } })
    render(<LevelCard data={d} />)
    expect(screen.getByTestId('level-chip').textContent).toBe('Level2')
    expect(screen.getByTestId('level-progress').textContent).toBe('0 of 30 to level 3')
  })
  it('moves to the new level when the data changes', () => {
    const view = render(<LevelCard data={data(15, { reward: 'full' })} />)
    view.rerender(<LevelCard data={data(30, { reward: 'full' })} />)
    expect(screen.getByTestId('level-chip').querySelector('.sr-only')?.textContent).toBe('2')
  })
})
