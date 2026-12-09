import { describe, expect, it } from 'vitest'
import { ageParts, formatAge, formatDate, formatWeight, todayISO } from '../utils/livestock'
import { maskId } from '../utils/format'

const NOW = new Date(2026, 9, 17)   // 17 Oct 2026

describe('age', () => {
  it('uses years from 2 years, with leftover months', () => {
    expect(formatAge('2024-10-17', NOW)).toBe('2 years')
    expect(formatAge('2023-06-10', NOW)).toBe('3 years 4 months')
    expect(formatAge('2025-10-17', NOW)).toBe('12 months')        // under 2 years stays in months
  })

  it('uses months from 3 months, weeks from 2 weeks, otherwise days', () => {
    expect(formatAge('2026-07-17', NOW)).toBe('3 months')
    expect(formatAge('2026-08-10', NOW)).toBe('9 weeks')           // ~2 months: shown in weeks
    expect(formatAge('2026-10-03', NOW)).toBe('2 weeks')
    expect(formatAge('2026-10-12', NOW)).toBe('5 days')
    expect(formatAge('2026-10-16', NOW)).toBe('1 day')
    expect(formatAge('2026-10-17', NOW)).toBe('0 days')
  })

  it('does not count a month that is not finished yet', () => {
    expect(ageParts('2026-07-18', NOW)).toMatchObject({ unit: 'WEEKS' })   // 2 months and 29 days
    expect(ageParts('2026-07-17', NOW)).toMatchObject({ unit: 'MONTHS', value: 3 })
  })

  it('reads a plain date as local time (no off-by-one day)', () => {
    expect(formatDate('2026-10-01')).toContain('1')
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('gives back the value the edit form pre-fills', () => {
    expect(ageParts('2023-10-17', NOW)).toEqual({ value: 3, unit: 'YEARS', extraMonths: 0 })
  })

  it('handles missing values', () => {
    expect(formatAge(null)).toBe('-')
    expect(formatWeight(null)).toBe('-')
    expect(formatWeight(448)).toBe('448 kg')
    expect(formatWeight(0.8)).toBe('0.8 kg')
  })
})

describe('maskId', () => {
  it('keeps only the last four characters', () => {
    expect(maskId('620315025011')).toBe('********5011')
    expect(maskId('1234')).toBe('1234')
    expect(maskId(null)).toBe('-')
  })
})
