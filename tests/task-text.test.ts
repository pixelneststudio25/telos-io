import { describe, expect, it } from 'vitest'
import { readTask } from '../src/domain/taskText'

const today = '2027-01-02' // a Saturday

describe('typed tasks', () => {
  it('reads day, time and repeat', () => {
    expect(readTask('Pay rent Friday 9am monthly', today)).toEqual({ title: 'Pay rent', date: '2027-01-08', time: '09:00', repeat: 'monthly' })
    expect(readTask('Call Mum tomorrow at 7:30 pm', today)).toEqual({ title: 'Call Mum', date: '2027-01-03', time: '19:30' })
    expect(readTask('Dentist 13 March', today).date).toBe('2027-03-13')
  })
  it('leaves ordinary words and refused parts alone', () => {
    expect(readTask('Buy 2 may flowers', today).date).toBe('2027-05-02')
    expect(readTask('Sat down with the team', today)).toEqual({ title: 'Sat down with the team' })
    expect(readTask('Read Friday notes', today, new Set(['date']))).toEqual({ title: 'Read Friday notes' })
    expect(readTask('Plan 31 Feb', today).date).toBeUndefined()
  })
})
