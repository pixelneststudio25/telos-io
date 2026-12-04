// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ScreenHeader } from '../src/components/ScreenHeader'
import { doneLabel, headerProgress } from '../src/app/dayProgress'
import type { DayView } from '../src/domain/today'

afterEach(cleanup)

const view = (done: number, total: number, paused = false): DayView => ({ key: '2026-12-04', rows: [], done, total, paused })

it('shows the title, the live subline and a decorative goal line', () => {
  render(<ScreenHeader title="Habits" subline="4 active · 2 of 5 done today" progress={{ value: 0.4 }} />)
  expect(screen.getByRole('heading', { name: 'Habits' })).toBeTruthy()
  expect(screen.getByText('4 active · 2 of 5 done today')).toBeTruthy()
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.getByTestId('header-goal').getAttribute('aria-hidden')).toBe('true')
})

it('makes the title a calendar button when onTitle is given', () => {
  render(<ScreenHeader title="Friday" subline="4 December" onTitle={() => {}} />)
  expect(screen.getByRole('button', { name: /Friday, 4 December. Open calendar/ })).toBeTruthy()
})

it('describes the day for the subline and the goal line', () => {
  expect(doneLabel(view(2, 5))).toBe('2 of 5 done')
  expect(doneLabel(view(5, 5), false, ' today')).toBe('All done today')
  expect(doneLabel(view(0, 0))).toBe('Nothing scheduled')
  expect(doneLabel(view(0, 4), true)).toBe('4 planned')
  expect(doneLabel(view(0, 0, true))).toBe('Paused')
  expect(headerProgress(view(5, 5))).toEqual({ value: 1, complete: true })
  expect(headerProgress(view(2, 4))).toEqual({ value: 0.5, complete: false })
  expect(headerProgress(view(0, 4), true)).toEqual({ value: 0 })
})
