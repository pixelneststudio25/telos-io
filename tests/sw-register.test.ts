import { describe, expect, it, vi } from 'vitest'
import { registerServiceWorker, type SWContainer, type SWRegistration } from '../src/lib/sw'

function fake(opts: { controller?: unknown; waiting?: boolean } = {}) {
  const posted: unknown[] = []
  const listeners: Record<string, Array<() => void>> = {}
  const regListeners: Record<string, Array<() => void>> = {}
  const installing = { state: 'installing', addEventListener: (_t: 'statechange', fn: () => void) => { (listeners.state ??= []).push(fn) } }
  const reg: SWRegistration & { installing: typeof installing | null } = {
    waiting: opts.waiting ? { postMessage: (m) => posted.push(m) } : null,
    installing: null,
    addEventListener: (t, fn) => { (regListeners[t] ??= []).push(fn) },
    update: vi.fn(async () => {}),
  }
  const container: SWContainer = { controller: opts.controller ?? null, register: vi.fn(async () => reg), addEventListener: (t, fn) => { (listeners[t] ??= []).push(fn) } }
  return { container, reg, installing, posted, listeners, regListeners }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('registerServiceWorker', () => {
  it('does nothing outside production', async () => {
    const f = fake()
    registerServiceWorker({ container: f.container, enabled: false, onUpdate: () => {} })
    await tick()
    expect(f.container.register).not.toHaveBeenCalled()
  })

  it('does not announce an update on the first install (no controller yet)', async () => {
    const f = fake({ waiting: true, controller: null })
    const onUpdate = vi.fn()
    registerServiceWorker({ container: f.container, enabled: true, onUpdate })
    await tick()
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('announces a version that was already waiting when the app opened', async () => {
    const f = fake({ waiting: true, controller: {} })
    const onUpdate = vi.fn()
    registerServiceWorker({ container: f.container, enabled: true, onUpdate })
    await tick()
    expect(onUpdate).toHaveBeenCalledTimes(1)
  })

  it('announces a version that finishes installing while the app is open, then applies it once', async () => {
    const f = fake({ controller: {} })
    const reload = vi.fn()
    const onUpdate = vi.fn()
    registerServiceWorker({ container: f.container, enabled: true, reload, onUpdate })
    await tick()
    expect(onUpdate).not.toHaveBeenCalled()
    f.reg.installing = f.installing
    f.regListeners.updatefound.forEach((fn) => fn())
    f.reg.waiting = { postMessage: (m) => f.posted.push(m) }
    f.installing.state = 'installed'
    f.listeners.state.forEach((fn) => fn())
    expect(onUpdate).toHaveBeenCalledTimes(1)
    const apply = onUpdate.mock.calls[0][0] as () => void
    apply()
    expect(f.posted).toEqual([{ type: 'skip-waiting' }])
    expect(reload).not.toHaveBeenCalled() // nothing reloads until the new worker takes over
    f.listeners.controllerchange.forEach((fn) => fn())
    f.listeners.controllerchange.forEach((fn) => fn())
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('survives a failed registration', async () => {
    const f = fake()
    f.container.register = vi.fn(async () => { throw new Error('nope') })
    expect(() => registerServiceWorker({ container: f.container, enabled: true, onUpdate: () => {} })).not.toThrow()
    await tick()
  })
})
