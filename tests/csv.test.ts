import { buildCsv, csvText } from '../src/lib/csv'
import { dataWith, habit } from './helpers'

describe('csv export', () => {
  it('writes a header and one row per logged day, oldest first', () => {
    const data = dataWith({
      habits: [habit({ id: 'a', name: 'Read', order: 0 }), habit({ id: 'b', name: 'Water', type: 'count', order: 1 })],
      logs: [
        { habitId: 'b', date: '2026-12-02', done: true, value: 8 },
        { habitId: 'a', date: '2026-12-02', done: true },
        { habitId: 'a', date: '2026-12-01', done: false, skipped: true },
      ],
    })
    expect(buildCsv(data).split('\r\n')).toEqual([
      'date,habit,type,status,value,minutes,items_done',
      '2026-12-01,Read,done,skipped,,,',
      '2026-12-02,Read,done,done,,,',
      '2026-12-02,Water,count,done,8,,',
      '',
    ])
  })

  it('labels partial progress and converts timer seconds to minutes', () => {
    const data = dataWith({
      habits: [habit({ id: 't', name: 'Focus', type: 'timer' }), habit({ id: 'c', name: 'Pack', type: 'checklist', order: 1 })],
      logs: [{ habitId: 't', date: '2026-12-02', done: false, seconds: 900 }, { habitId: 'c', date: '2026-12-02', done: false, items: ['x', 'y'] }, { habitId: 'c', date: '2026-12-03', done: false }],
    })
    const rows = buildCsv(data).trim().split('\r\n')
    expect(rows[1]).toBe('2026-12-02,Focus,timer,partial,,15,')
    expect(rows[2]).toBe('2026-12-02,Pack,checklist,partial,,,2')
    expect(rows[3]).toBe('2026-12-03,Pack,checklist,not done,,,')
  })

  it('quotes commas, quotes and line breaks, and defuses spreadsheet formulas', () => {
    expect(csvText('Read, then write')).toBe('"Read, then write"')
    expect(csvText('Say "hi"')).toBe('"Say ""hi"""')
    expect(csvText('a\nb')).toBe('"a\nb"')
    expect(csvText('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvText('+1 push-up')).toBe("'+1 push-up")
    expect(csvText('@home')).toBe("'@home")
    expect(csvText('Plain')).toBe('Plain')
  })

  it('names a log whose habit was deleted, and an empty export is just the header', () => {
    expect(buildCsv(dataWith({ logs: [{ habitId: 'gone', date: '2026-12-02', done: true }] })).split('\r\n')[1]).toBe('2026-12-02,Deleted habit,,done,,,')
    expect(buildCsv(dataWith())).toBe('date,habit,type,status,value,minutes,items_done\r\n')
  })
})
