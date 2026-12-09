import { describe, expect, it } from 'vitest'
import { buildMonthGrid, currentMonth, monthLabel, shiftMonth } from '../utils/calendar'

describe('calendar helpers', () => {
  it('builds October 2026: starts on a Thursday, 31 days, whole weeks', () => {
    const weeks = buildMonthGrid('2026-10')
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    expect(weeks[0].slice(0, 4)).toEqual([null, null, null, null])          // Sun..Wed are empty
    expect(weeks[0][4]).toBe('2026-10-01')                                  // Thursday
    expect(weeks.flat().filter(Boolean)).toHaveLength(31)
    expect(weeks.at(-1).filter(Boolean).at(-1)).toBe('2026-10-31')
  })

  it('handles a month that starts on Sunday and February in a leap year', () => {
    expect(buildMonthGrid('2026-11')[0][0]).toBe('2026-11-01')
    expect(buildMonthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29)
    expect(buildMonthGrid('2027-02').flat().filter(Boolean)).toHaveLength(28)
  })

  it('moves between months across year ends', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-10', 0)).toBe('2026-10')
    expect(shiftMonth('2026-10', 15)).toBe('2028-01')
  })

  it('labels and finds the current month', () => {
    expect(monthLabel('2026-10')).toContain('2026')
    expect(currentMonth(new Date(2026, 0, 31))).toBe('2026-01')
  })
})
