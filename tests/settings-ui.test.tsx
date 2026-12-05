// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmSheet, SegmentedControl, SettingsGroup, SettingsRow } from '../src/components/settings'

afterEach(cleanup)

describe('settings components', () => {
  it('a row with no handler is plain text, with one it is a button', () => {
    const on = vi.fn()
    render(<SettingsGroup title="About"><SettingsRow label="Version" value="1.0" /><SettingsRow label="Open" onClick={on} /></SettingsGroup>)
    expect(screen.queryByRole('button', { name: /Version/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Open/ }))
    expect(on).toHaveBeenCalledOnce()
    expect(screen.getByRole('heading', { name: 'About' })).toBeTruthy()
  })

  it('segmented control is a radio group with one tab stop and arrow-key movement', () => {
    const on = vi.fn()
    const opts = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }] as const
    render(<SegmentedControl name="t" label="Letters" value="a" options={opts} onChange={on} />)
    expect(screen.getByRole('radiogroup', { name: 'Letters' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'A' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'B' }).getAttribute('tabindex')).toBe('-1')
    fireEvent.keyDown(screen.getByRole('radio', { name: 'A' }), { key: 'ArrowRight' })
    expect(on).toHaveBeenLastCalledWith('b')
    fireEvent.keyDown(screen.getByRole('radio', { name: 'A' }), { key: 'End' })
    expect(on).toHaveBeenLastCalledWith('c')
    fireEvent.click(screen.getByRole('radio', { name: 'C' }))
    expect(on).toHaveBeenLastCalledWith('c')
  })

  it('confirm sheet confirms, cancels, and blocks a disabled confirm', () => {
    const confirm = vi.fn(), close = vi.fn()
    const { rerender } = render(<ConfirmSheet open onClose={close} title="Erase" body="Gone for good." confirmLabel="Erase everything" onConfirm={confirm} confirmDisabled danger />)
    expect((screen.getByRole('button', { name: 'Erase everything' }) as HTMLButtonElement).disabled).toBe(true)
    rerender(<ConfirmSheet open onClose={close} title="Erase" body="Gone for good." confirmLabel="Erase everything" onConfirm={confirm} danger />)
    fireEvent.click(screen.getByRole('button', { name: 'Erase everything' }))
    expect(confirm).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(close).toHaveBeenCalledOnce()
    expect(screen.getByText('Gone for good.')).toBeTruthy()
  })
})
