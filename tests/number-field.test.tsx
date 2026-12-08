// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { NumberField } from '../src/components/NumberField'

afterEach(() => cleanup())

function Harness({ start = 8, min = 1, max = 999, spy }: { start?: number; min?: number; max?: number; spy?: (n: number) => void }) {
  const [v, setV] = useState(start)
  return <>
    <NumberField label="Daily target" value={v} min={min} max={max} presets={[3, 5, 10]} onChange={(n) => { spy?.(n); setV(n) }} />
    <output data-testid="value">{v}</output>
  </>
}
const input = () => screen.getByRole('textbox', { name: 'Daily target' }) as HTMLInputElement
const value = () => screen.getByTestId('value').textContent

it('lets the field be emptied and retyped, so 1 never sticks', () => {
  render(<Harness start={1} />)
  fireEvent.focus(input())
  fireEvent.change(input(), { target: { value: '' } })
  expect(input().value).toBe('')
  expect(value()).toBe('1') // last valid value stays committed while empty
  fireEvent.change(input(), { target: { value: '7' } })
  expect(input().value).toBe('7')
  expect(value()).toBe('7')
})

it('snaps back to the last valid value when left empty or below the minimum', () => {
  render(<Harness start={5} />)
  fireEvent.focus(input())
  fireEvent.change(input(), { target: { value: '' } })
  fireEvent.blur(input())
  expect(input().value).toBe('5')
  fireEvent.focus(input())
  fireEvent.change(input(), { target: { value: '0' } })
  fireEvent.blur(input())
  expect(input().value).toBe('5')
  expect(value()).toBe('5')
})

it('ignores non-digits and caps at the maximum', () => {
  render(<Harness start={5} max={999} />)
  fireEvent.focus(input())
  fireEvent.change(input(), { target: { value: '12ab' } })
  expect(input().value).toBe('12')
  fireEvent.change(input(), { target: { value: '99999' } })
  expect(Number(value())).toBeLessThanOrEqual(999)
})

it('steps with the buttons, respects the bounds and offers presets', () => {
  const spy = vi.fn()
  render(<Harness start={2} min={1} max={3} spy={spy} />)
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Increase Daily target' }), { pointerType: 'touch' })
  fireEvent.pointerUp(screen.getByRole('button', { name: 'Increase Daily target' }))
  expect(value()).toBe('3')
  expect((screen.getByRole('button', { name: 'Increase Daily target' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '3' }))
  expect(value()).toBe('3')
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Decrease Daily target' }), { pointerType: 'touch' })
  fireEvent.pointerUp(screen.getByRole('button', { name: 'Decrease Daily target' }))
  expect(value()).toBe('2')
})

it('uses ArrowUp and ArrowDown on the keyboard', () => {
  render(<Harness start={4} />)
  fireEvent.keyDown(input(), { key: 'ArrowUp' })
  expect(value()).toBe('5')
  fireEvent.keyDown(input(), { key: 'ArrowDown' })
  fireEvent.keyDown(input(), { key: 'ArrowDown' })
  expect(value()).toBe('3')
})

it('no raw number input is left anywhere in src', () => {
  const files = import.meta.glob('../src/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const hits = Object.entries(files).filter(([, text]) => /type=["']number["']/.test(text)).map(([name]) => name)
  expect(Object.keys(files).length).toBeGreaterThan(20)
  expect(hits).toEqual([])
})
