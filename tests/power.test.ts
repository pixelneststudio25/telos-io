import { describe, expect, it } from 'vitest'
import { batterySteps } from '../src/lib/power'

describe('battery help', () => {
  it('gives Infinix and Tecno their auto-start step', () => {
    for (const m of ['INFINIX MOBILITY LIMITED', 'TECNO']) expect(batterySteps(m).join(' ')).toContain('Auto-start')
  })
  it('always has steps for an unknown maker', () => {
    expect(batterySteps('').length).toBeGreaterThan(1)
  })
})
