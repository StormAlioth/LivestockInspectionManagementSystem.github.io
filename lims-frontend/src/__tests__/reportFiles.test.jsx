import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BarChart, DonutChart } from '../components/ReportCharts'
import { csvBlob, csvCell, reportCsvText } from '../utils/reportCsv'
import { buildReportModel, reportFileName } from '../utils/reportModel'
import { buildReportPdf, buildReportPdfDoc } from '../utils/reportPdf'
import { EMPTY_LIVESTOCK, HEALTH_REPORT, LIVESTOCK_REPORT, VACCINATION_REPORT } from './fixtures/reports'

const readBlob = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsText(blob) })
const bytes = (doc) => Buffer.from(doc.output('arraybuffer')).toString('latin1')

describe('report model: what the page, the PDF and the CSV all show', () => {
  it('livestock: cards, three charts and four tables from the requirement', () => {
    const m = buildReportModel(LIVESTOCK_REPORT)
    expect(m.title).toBe('Livestock Report')
    expect(m.cards.map((c) => [c.label, c.value])).toEqual([['Total animals', 530], ['Cows', 5], ['Goats', 5], ['Chickens (birds)', 520]])
    expect(m.charts.map((c) => [c.title, c.kind])).toEqual([['Livestock by species', 'donut'], ['By age group', 'bars'], ['By farm location', 'bars']])
    expect(m.tables.map((t) => t.title)).toEqual(['By species', 'By age group', 'By farm location', 'Animal list'])
    expect(m.charts[1].items.reduce((n, x) => n + x.value, 0)).toBe(530)          // the age groups add up to the total
  })

  it('livestock: the animal list reads like the screen (readable status, gender, age) and marks missing values', () => {
    const list = buildReportModel(LIVESTOCK_REPORT).tables[3]
    const sick = list.rows.find((r) => r[0] === 'COW-004')
    expect(sick[2]).toBe('Cow')
    expect(sick[4]).toBe('Female')
    expect(sick[9]).toBe('Sick')
    const batch = list.rows.find((r) => r[0] === 'CHK-A-01')
    expect(batch[4]).toBe('\u2013')                  // no gender for a batch
    expect(batch[5]).toBe(200)
    const noLocation = list.rows.find((r) => r[0] === 'GOAT-099')
    expect(noLocation[1]).toBe('\u2013')             // no name
    expect(noLocation[8]).toBe('\u2013')             // no weight
    expect(noLocation[10]).toBe('\u2013')            // no location
  })

  it('health: six cards, a status chart with the same colours as the status badges, and the lists the requirement asks for', () => {
    const m = buildReportModel(HEALTH_REPORT)
    expect(m.cards.map((c) => [c.label, c.value])).toEqual([['Total animals', 14], ['Healthy', 10], ['Under observation', 1], ['Sick', 1], ['Under treatment', 1], ['Quarantined', 1]])
    expect(m.charts[0].items.map((i) => i.tone)).toEqual(['ok', 'warn', 'bad', 'treat', 'quarantine'])
    expect(m.tables.map((t) => t.title)).toEqual(['Animals needing attention', 'Active disease occurrences', 'Active disease cases', 'Period figures'])
    const attention = m.tables[0].rows
    expect(attention.map((r) => r[0])).toEqual(['CHK-B-01', 'COW-004', 'GOAT-101'])
    expect(attention[0][3]).toBe('Quarantined')
    expect(attention[2][5]).toBe('\u2013')            // GOAT-101 has no open disease on file
    expect(m.tables[2].rows[0]).toContain('Severe')
  })

  it('vaccination: the four sketch figures, a status chart, and the upcoming / overdue / given lists', () => {
    const m = buildReportModel(VACCINATION_REPORT)
    expect(m.cards.map((c) => [c.label, c.value])).toEqual([['Completed', 9], ['Due soon', 2], ['Scheduled', 3], ['Overdue', 2]])
    expect(m.charts[0].kind).toBe('donut')
    expect(m.tables.map((t) => t.title)).toEqual(['Upcoming vaccinations', 'Overdue boosters', 'Vaccinations given'])
    expect(m.tables[0].rows[0]).toEqual(['Appointment', 'COW-002 (Comel)', 'Foot-and-Mouth Disease (FMD)', '5 Dec 2026', 'Approved at 10:30'])
    expect(m.tables[1].rows[0][3]).toBe(35)
    expect(m.tables[2].rows[1].slice(3)).toEqual(['1 ml', '\u2013', 'None needed'])
  })

  it('states the filters in plain words, and what the dates mean for that report', () => {
    const f = { ...HEALTH_REPORT, farm_label: 'Ladang Berkat', filters: { species: 'COW', date_from: '2026-10-01', date_to: '2026-10-31', farm_id: 1 } }
    const meta = Object.fromEntries(buildReportModel(f).meta)
    expect(meta.Farm).toBe('Ladang Berkat')
    expect(meta.Species).toBe('Cow')                  // the same wording as the species filter
    expect(meta.Period).toBe('1 Oct 2026 to 31 Oct 2026')
    expect(Object.fromEntries(buildReportModel(HEALTH_REPORT).meta).Period).toBe('All time')
    expect(Object.fromEntries(buildReportModel({ ...HEALTH_REPORT, filters: { ...HEALTH_REPORT.filters, date_from: '2026-10-01' } }).meta).Period).toBe('1 Oct 2026 to today')
    expect(buildReportModel(HEALTH_REPORT).periodNote).toMatch(/as of now/)
    expect(buildReportModel(LIVESTOCK_REPORT).periodNote).toMatch(/acquired/)
  })

  it('names files LIMS_<Type>_Report_<date>', () => {
    expect(reportFileName(buildReportModel(HEALTH_REPORT), new Date(2026, 9, 7))).toBe('LIMS_Health_Report_2026-10-07')
  })
})

describe('CSV file', () => {
  it('quotes commas, quotes and line breaks, and doubles inner quotes', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('Katjang, mixed')).toBe('"Katjang, mixed"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(csvCell(null)).toBe('')
    expect(csvCell(42)).toBe('42')
  })

  it('defuses spreadsheet formulas typed into names or notes, but leaves real numbers alone', () => {
    expect(csvCell('=HYPERLINK("http://evil.example","click")')).toBe('"\'=HYPERLINK(""http://evil.example"",""click"")"')
    expect(csvCell('+cmd|calc')).toBe("'+cmd|calc")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell('-2+3')).toBe("'-2+3")
    expect(csvCell('-5')).toBe('-5')                   // a plain negative number is not a formula
    expect(csvCell(-5)).toBe('-5')
    expect(csvCell('\u2013')).toBe('\u2013')           // the "no value" dash is harmless
  })

  it('has the Excel UTF-8 marker, Windows line endings, and the same sections as the page', () => {
    const text = reportCsvText(buildReportModel(VACCINATION_REPORT))
    expect(text.charCodeAt(0)).toBe(0xFEFF)
    expect(text).toContain('\r\n')
    expect(text.replace(/\r\n/g, '').includes('\n')).toBe(false)             // every line break is a Windows one
    const lines = text.slice(1).split('\r\n')
    expect(lines[0]).toBe('LIMS Vaccination Report')
    expect(lines).toContain('Farm,All farms')
    expect(lines).toContain('Summary')
    expect(lines).toContain('Completed,9')
    expect(lines).toContain('Upcoming vaccinations')
    expect(lines).toContain('Type,Animal,Vaccine,Date,Detail')
    expect(lines).toContain('Appointment,COW-002 (Comel),Foot-and-Mouth Disease (FMD),5 Dec 2026,Approved at 10:30')
    expect(lines).toContain('Overdue boosters')
    expect(lines).toContain('Vaccinations given')
  })

  it('writes every animal of the list, and says so for an empty table', () => {
    const lines = reportCsvText(buildReportModel(LIVESTOCK_REPORT)).split('\r\n')
    expect(lines.filter((l) => /^(COW|CHK|GOAT)-/.test(l))).toHaveLength(4)
    const goat = lines.find((l) => l.startsWith('GOAT-099,'))
    expect(goat.startsWith('GOAT-099,\u2013,Goat,"Katjang, mixed",Male,1,')).toBe(true)      // the comma inside the breed is protected by quotes
    const empty = reportCsvText(buildReportModel(EMPTY_LIVESTOCK)).split('\r\n')
    expect(empty).toContain('No animals match these filters.')
  })

  it('notes when a list was cut short', () => {
    expect(reportCsvText(buildReportModel({ ...LIVESTOCK_REPORT, truncated: true }))).toContain('The list was cut short at 5000 rows.')
  })

  it('is delivered as a text/csv file whose content survives a round trip', async () => {
    const blob = csvBlob(buildReportModel(HEALTH_REPORT))
    expect(blob.type).toBe('text/csv;charset=utf-8')
    const back = await readBlob(blob)
    expect(back).toContain('Animals needing attention')
    expect(back).toContain('CHK-B-01,Broiler Batch B1,Chicken,Quarantined')
  })
})

describe('PDF file', () => {
  it('is a real PDF with the title, the filters, the figures and numbered pages', () => {
    const doc = buildReportPdfDoc(buildReportModel(HEALTH_REPORT), { generatedBy: 'Ahmad Farhan' })
    const raw = bytes(doc)
    expect(raw.startsWith('%PDF-')).toBe(true)
    expect(raw).toContain('LIMS - Health Report')
    expect(raw).toContain('Generated by: Ahmad Farhan')
    expect(raw).toContain('Newcastle Disease')
    expect(raw).toContain('Animals needing attention')
    expect(raw).toMatch(/Page 1 of \d/)
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })

  it('uses a wide page for the long animal list and a normal page for the others', () => {
    const wide = buildReportPdfDoc(buildReportModel(LIVESTOCK_REPORT)).internal.pageSize
    const tall = buildReportPdfDoc(buildReportModel(VACCINATION_REPORT)).internal.pageSize
    expect(wide.getWidth()).toBeGreaterThan(wide.getHeight())
    expect(tall.getHeight()).toBeGreaterThan(tall.getWidth())
  })

  it('carries on over extra pages for a long list, and numbers them all', () => {
    const many = { ...LIVESTOCK_REPORT, animals: Array.from({ length: 90 }, (_, i) => ({ ...LIVESTOCK_REPORT.animals[0], tag_code: `COW-${String(i + 1).padStart(3, '0')}` })) }
    const doc = buildReportPdfDoc(buildReportModel(many))
    const pages = doc.getNumberOfPages()
    expect(pages).toBeGreaterThan(2)
    expect(bytes(doc)).toContain(`Page ${pages} of ${pages}`)
    expect(bytes(doc)).toContain('COW-090')
  })

  it('still builds when there is nothing to show', () => {
    const raw = bytes(buildReportPdfDoc(buildReportModel(EMPTY_LIVESTOCK)))
    expect(raw).toContain('No animals match these filters.')
  })

  it('is delivered as a PDF blob', () => {
    const blob = buildReportPdf(buildReportModel(VACCINATION_REPORT), { generatedBy: 'Admin' })
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(1000)
  })
})

describe('charts', () => {
  it('donut: one slice per non-zero item, percentages, total in the middle, and a spoken summary', () => {
    render(<DonutChart title="Vaccination status" items={[{ label: 'Completed', value: 9 }, { label: 'Due soon', value: 3 }, { label: 'Overdue', value: 0 }]} />)
    expect(screen.getAllByTestId('donut-slice')).toHaveLength(2)                      // a zero-size slice is not drawn
    expect(screen.getByRole('img')).toHaveAccessibleName('Vaccination status: Completed 9, Due soon 3, Overdue 0')
    const legend = screen.getByRole('list')
    expect(within(legend).getByText('75%')).toBeInTheDocument()
    expect(within(legend).getByText('25%')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()                                 // total
  })

  it('donut: says there is no data instead of drawing an empty ring', () => {
    render(<DonutChart title="Species" items={[{ label: 'Cows', value: 0 }]} />)
    expect(screen.getByText('No data for these filters.')).toBeInTheDocument()
    expect(screen.queryAllByTestId('donut-slice')).toHaveLength(0)
  })

  it('bars: widths are drawn to scale against the largest', () => {
    render(<BarChart title="By age" items={[{ label: 'A', value: 200 }, { label: 'B', value: 50 }, { label: 'C', value: 0 }]} />)
    const widths = screen.getAllByTestId('bar').map((b) => b.style.width)
    expect(widths).toEqual(['100%', '25%', '0%'])
    expect(screen.getByRole('img')).toHaveAccessibleName('By age: A 200, B 50, C 0')
  })

  it('bars: no data message when everything is zero', () => {
    render(<BarChart title="Empty" items={[{ label: 'A', value: 0 }]} />)
    expect(screen.getByText('No data for these filters.')).toBeInTheDocument()
  })
})
