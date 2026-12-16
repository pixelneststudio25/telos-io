// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReflectionSheet } from '../src/app/reflect/ReflectionSheet'
import { REFLECTION_MAX, type Reflection } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

let n = 0
const make = async (reflections: Reflection[] = []) => {
  const data = dataWith({ reflections })
  const db = new TelosDB(`rsheet-${n++}`)
  await replaceAll(db, data)
  return new Store(db, data)
}
const ex: Reflection = { id: 'e1', date: '2026-12-02', promptId: 'day-helped', chips: ['plan'], text: 'Planned ahead and it helped.', createdAt: '2026-12-02T20:00:00.000Z', updatedAt: '2026-12-02T20:00:00.000Z' }
const mount = (store: Store, p: Partial<Parameters<typeof ReflectionSheet>[0]> = {}) => {
  const onClose = vi.fn()
  render(<ReflectionSheet open promptId="day-helped" date="2026-12-15" store={store} onClose={onClose} {...p} />)
  return { onClose }
}
const box = () => screen.getByRole('textbox') as HTMLTextAreaElement
const chip = (name: string) => screen.getByRole('button', { name })
const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
const live = (s: Store) => s.getSnapshot().data.reflections
afterEach(cleanup)
beforeEach(() => { vi.restoreAllMocks() })

describe('the reflection sheet', () => {
  it('shows the prompt as the dialog name, its chips and an empty box with Save off', async () => {
    mount(await make())
    expect(screen.getByRole('dialog', { name: 'What helped you today?' })).toBeTruthy()
    expect(screen.getAllByRole('button', { pressed: false }).map((b) => b.textContent)).toEqual(['Planned ahead', 'A small start', 'Good rest', 'Someone’s support'])
    expect(box().value).toBe('')
    expect(save().disabled).toBe(true)
  })
  it('a chip adds its words, marks itself, and the next chip is added after a space', async () => {
    mount(await make())
    fireEvent.click(chip('Planned ahead'))
    expect(box().value).toBe('Planned ahead')
    expect(chip('Planned ahead').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(chip('Good rest'))
    expect(box().value).toBe('Planned ahead Good rest')
  })
  it('tapping a marked chip unmarks it and keeps every word', async () => {
    mount(await make())
    fireEvent.click(chip('Planned ahead'))
    fireEvent.change(box(), { target: { value: 'Planned ahead, and then I walked.' } })
    fireEvent.click(chip('Planned ahead'))
    expect(chip('Planned ahead').getAttribute('aria-pressed')).toBe('false')
    expect(box().value).toBe('Planned ahead, and then I walked.')
  })
  it('does not add a chip that would pass 500 characters, and leaves it unmarked', async () => {
    mount(await make())
    fireEvent.change(box(), { target: { value: 'x'.repeat(REFLECTION_MAX - 5) } })
    fireEvent.click(chip('A small start'))
    expect(box().value).toHaveLength(REFLECTION_MAX - 5)
    expect(chip('A small start').getAttribute('aria-pressed')).toBe('false')
  })
  it('stops the box at 500 characters and warns from 450', async () => {
    mount(await make())
    expect(box().maxLength).toBe(REFLECTION_MAX)
    fireEvent.change(box(), { target: { value: 'x'.repeat(449) } })
    expect(screen.getByTestId('reflect-count').textContent).toBe('449 / 500')
    expect(screen.getByTestId('reflect-count').className).not.toContain('text-danger')
    fireEvent.change(box(), { target: { value: 'x'.repeat(450) } })
    expect(screen.getByTestId('reflect-count').className).toContain('text-danger')
  })
  it('a chip alone is not an answer until words are in the box: Save needs real words', async () => {
    mount(await make())
    fireEvent.change(box(), { target: { value: '   ' } })
    expect(save().disabled).toBe(true)
    fireEvent.change(box(), { target: { value: 'Went well.' } })
    expect(save().disabled).toBe(false)
  })
  it('saves a new answer with the date, prompt, chips and trimmed words, then closes', async () => {
    const store = await make()
    const { onClose } = mount(store)
    fireEvent.click(chip('A small start'))
    fireEvent.change(box(), { target: { value: '  A small start made it easy.  ' } })
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(live(store)).toHaveLength(1)
    expect(live(store)[0]).toMatchObject({ date: '2026-12-15', promptId: 'day-helped', chips: ['start'], text: 'A small start made it easy.' })
    expect(live(store)[0].createdAt).toBe(live(store)[0].updatedAt)
  })
  it('editing prefills the words and chips, and saves over the same entry', async () => {
    const store = await make([ex])
    const { onClose } = mount(store, { existing: ex, date: ex.date })
    expect(box().value).toBe(ex.text)
    expect(chip('Planned ahead').getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(box(), { target: { value: 'Better words.' } })
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(live(store)).toHaveLength(1)
    expect(live(store)[0]).toMatchObject({ id: 'e1', text: 'Better words.', chips: ['plan'], createdAt: ex.createdAt })
    expect(live(store)[0].updatedAt).not.toBe(ex.updatedAt)
  })
  it('keeps your words and says so when the save fails', async () => {
    const store = await make()
    vi.spyOn(store, 'addReflection').mockRejectedValue(new Error('disk'))
    const { onClose } = mount(store)
    fireEvent.change(box(), { target: { value: 'Do not lose this.' } })
    fireEvent.click(save())
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t save. Try again.')
    expect(box().value).toBe('Do not lose this.')
    expect(onClose).not.toHaveBeenCalled()
    expect(save().disabled).toBe(false)
  })
  it('shows an answer from an unknown prompt as "Reflection", with no chips, and still lets it be edited', async () => {
    const odd = { ...ex, id: 'o1', promptId: 'from-the-future', chips: ['mystery'] }
    const store = await make([odd])
    mount(store, { promptId: odd.promptId, existing: odd, date: odd.date })
    expect(screen.getByRole('dialog', { name: 'Reflection' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Quick starters' })).toBeNull()
    fireEvent.change(box(), { target: { value: 'Edited.' } })
    fireEvent.click(save())
    await waitFor(() => expect(live(store)[0].text).toBe('Edited.'))
    expect(live(store)[0].chips).toEqual(['mystery'])
  })
  it('starts clean each time it opens', async () => {
    const store = await make()
    const { rerender } = render(<ReflectionSheet open promptId="day-helped" date="2026-12-15" store={store} onClose={() => {}} />)
    fireEvent.change(box(), { target: { value: 'Half written' } })
    rerender(<ReflectionSheet open={false} promptId="day-helped" date="2026-12-15" store={store} onClose={() => {}} />)
    rerender(<ReflectionSheet open promptId="day-helped" date="2026-12-15" store={store} onClose={() => {}} />)
    expect(box().value).toBe('')
  })
  it('every chip and Save are at least 48 px tall', async () => {
    mount(await make())
    for (const b of screen.getAllByRole('button', { pressed: false })) expect(b.className).toContain('h-12')
    expect(save().className).toContain('h-14')
  })
})
