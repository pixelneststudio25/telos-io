import { describe, expect, it } from 'vitest'
import { buildPushSnapshot } from '../src/lib/push'
import type { Data } from '../src/domain/types'

const data = { habits: [], logs: [], notes: [], habitNotes: [], reflections: [], seasons: [], challenges: [], shields: [], settings: { summaryTime: '20:00', recapDay: 0, recapTime: '18:00' },
  tasks: [{ id: 'a', title: 'Rent', date: '2027-01-05', level: 'important', repeat: 'none', day: 5 }] } as unknown as Data

describe('task reminders', () => {
  it('plans an important task the evening before and on the morning', () => {
    const got = buildPushSnapshot(data, null, new Date('2027-01-01T09:00:00').getTime()).prefs.habits.map((h) => `${h.date} ${h.time}`)
    expect(got).toEqual(['2027-01-04 18:00', '2027-01-05 08:00'])
  })
})
