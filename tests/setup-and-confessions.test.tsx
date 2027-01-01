// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LazyMotion, domAnimation } from 'motion/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ConfessionList } from '../src/app/christian/ConfessionList'
import { SetupQuestions } from '../src/app/christian/SetupQuestions'
import { emptyData } from '../src/domain/types'
import { TelosDB } from '../src/state/db'
import { Store } from '../src/state/store'

const make = () => new Store(new TelosDB(`t-${Math.random()}`), emptyData())
afterEach(cleanup)

describe('setup questions', () => {
  it('moves from the faith question to the habits', async () => {
    render(<LazyMotion features={domAnimation}><SetupQuestions store={make()} onDone={() => {}} /></LazyMotion>)
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Choose my habits' }))
    expect(await screen.findByRole('checkbox', { name: 'Morning prayer' })).toBeTruthy()
  })
})

describe('confession list', () => {
  it('adds a line of your own', () => {
    const store = make()
    render(<ConfessionList store={store} />)
    fireEvent.change(screen.getByLabelText('Your confession'), { target: { value: 'I am bold.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(store.getSnapshot().data.settings.confessionsOwn?.[0].text).toBe('I am bold.')
  })
})
