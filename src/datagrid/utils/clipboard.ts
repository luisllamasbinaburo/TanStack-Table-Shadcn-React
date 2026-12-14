import type { Row } from '@tanstack/react-table'
import { cellKey, parseCellKey } from './selection'

interface ClipboardSource<TData extends object> {
  columnIds: string[]
  getValue: (row: Row<TData>, columnId: string) => string
  getLabel: (columnId: string) => string
}

function quote(value: string) {
  const normalized = value.replace(/\r?\n/g, ' ')
  return /[\t"]/.test(normalized) ? `"${normalized.replace(/"/g, '""')}"` : normalized
}

function withHeaders(lines: string[], columnIds: string[], getLabel: (columnId: string) => string, include: boolean) {
  if (include) lines.unshift(columnIds.map((columnId) => quote(getLabel(columnId))).join('\t'))
  return lines.join('\r\n')
}

/** TSV de filas completas (columnas de datos visibles). */
export function buildRowsText<TData extends object>(
  rows: Row<TData>[],
  source: ClipboardSource<TData>,
  includeHeaders = false
) {
  const lines = rows.map((row) => source.columnIds.map((columnId) => quote(source.getValue(row, columnId))).join('\t'))
  return withHeaders(lines, source.columnIds, source.getLabel, includeHeaders)
}

/** TSV del rectangulo que envuelve las celdas seleccionadas; las no seleccionadas quedan vacias. */
export function buildCellsText<TData extends object>(
  rows: Row<TData>[],
  selected: Set<string>,
  source: ClipboardSource<TData>,
  includeHeaders = false
) {
  const rowIds = new Set<string>()
  const columnIdsSet = new Set<string>()
  for (const key of selected) {
    const { rowId, columnId } = parseCellKey(key)
    rowIds.add(rowId)
    columnIdsSet.add(columnId)
  }
  const rowIndexes = rows.flatMap((row, i) => rowIds.has(row.id) ? [i] : [])
  const columnIndexes = source.columnIds.flatMap((id, i) => columnIdsSet.has(id) ? [i] : [])
  if (!rowIndexes.length || !columnIndexes.length) return ''

  const columnIds = source.columnIds.slice(columnIndexes[0], columnIndexes[columnIndexes.length - 1] + 1)
  const lines = rows.slice(rowIndexes[0], rowIndexes[rowIndexes.length - 1] + 1).map((row) =>
    columnIds.map((columnId) =>
      selected.has(cellKey(row.id, columnId)) ? quote(source.getValue(row, columnId)) : ''
    ).join('\t')
  )
  return withHeaders(lines, columnIds, source.getLabel, includeHeaders)
}

function copyWithTextarea(text: string) {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  Object.assign(textarea.style, { position: 'fixed', top: '-9999px', left: '-9999px' })
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } finally {
    document.body.removeChild(textarea)
  }
}

export async function copyText(text: string) {
  if (!text) return false
  try {
    if (!navigator.clipboard?.writeText) return copyWithTextarea(text)
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return copyWithTextarea(text)
  }
}

// Excel uses TSV with doubled quotes and quoted fields for tabs and line breaks.
export function parseClipboardText(text: string): string[][] | null {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') field += char
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (char === '\t' || char === '\r' || char === '\n') {
      row.push(field)
      field = ''
      closed = false
      if (char !== '\t') {
        rows.push(row)
        row = []
        if (char === '\r' && text[i + 1] === '\n') i++
      }
    } else if (closed) return null
    else if (!field && char === '"') quoted = true
    else field += char
  }
  if (quoted) return null
  if (row.length || field || closed) rows.push([...row, field])
  return rows
}
