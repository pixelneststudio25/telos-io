// @vitest-environment jsdom
import { useState } from 'react'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sheet } from '../src/components/Sheet'

afterEach(cleanup)

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Sheet open={open} onClose={() => { setOpen(false); onClose() }} title="New habit" footer={<button>Save</button>}>
        <input aria-label="Name" />
      </Sheet>
    </>
  )
}

it('opens as a modal dialog with the first control focused and page scroll locked', async () => {
  render(<Harness />)
  fireEvent.click(screen.getByText('Open'))
  const dialog = await screen.findByRole('dialog', { name: 'New habit' })
  expect(dialog.getAttribute('aria-modal')).toBe('true')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
  expect(document.documentElement.style.overflow).toBe('hidden')
  expect('sheetOpen' in document.documentElement.dataset).toBe(true)
})

it('keeps Tab inside the sheet in both directions', async () => {
  render(<Harness />)
  fireEvent.click(screen.getByText('Open'))
  await screen.findByRole('dialog')
  const close = screen.getByRole('button', { name: 'Close' }), save = screen.getByText('Save')
  save.focus()
  fireEvent.keyDown(document, { key: 'Tab' })
  expect(document.activeElement).toBe(close)
  close.focus()
  fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(save)
})

it('closes on Escape and on the scrim, then restores focus and scroll', async () => {
  const onClose = vi.fn()
  render(<Harness onClose={onClose} />)
  const trigger = screen.getByText('Open')
  trigger.focus()
  fireEvent.click(trigger)
  await screen.findByRole('dialog')
  fireEvent.keyDown(document, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(trigger)
  expect(document.documentElement.style.overflow).toBe('')
  fireEvent.click(trigger)
  fireEvent.click(await screen.findByTestId('scrim'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(onClose).toHaveBeenCalledTimes(2)
})
