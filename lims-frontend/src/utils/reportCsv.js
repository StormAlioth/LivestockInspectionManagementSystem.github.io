// CSV export (LIMS_04_05_03). One file with the same sections as the page: details, summary, then each table.

/** Quotes a value when needed, and defuses spreadsheet formulas ("=cmd...") that could run when the file is opened. */
export function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const line = (cells) => cells.map(csvCell).join(',')

export function reportCsvText(model) {
  const out = [line([`LIMS ${model.title}`])]
  for (const [k, v] of model.meta) out.push(line([k, v]))
  out.push('', line(['Summary']))
  for (const c of model.cards) out.push(line([c.label, c.value]))
  for (const table of model.tables) {
    out.push('', line([table.title]), line(table.head))
    if (table.rows.length === 0) out.push(line([table.empty ?? 'No data']))
    for (const row of table.rows) out.push(line(row))
    if (table.truncated) out.push(line(['The list was cut short at 5000 rows.']))
  }
  return `\uFEFF${out.join('\r\n')}\r\n`            // BOM so Excel reads accents correctly; CRLF as spreadsheets expect
}

export function csvBlob(model) {
  return new Blob([reportCsvText(model)], { type: 'text/csv;charset=utf-8' })
}
