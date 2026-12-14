import type { Row } from '@tanstack/react-table'
import { cellKey } from './selection'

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
  const keys = Array.from(selected)
  const rowIndexes = rows
    .map((row, index) => keys.some((key) => key.startsWith(`${row.id}::`)) ? index : -1)
    .filter((index) => index >= 0)
  const columnIndexes = source.columnIds
    .map((columnId, index) => keys.some((key) => key.endsWith(`::${columnId}`)) ? index : -1)
    .filter((index) => index >= 0)
  if (!rowIndexes.length || !columnIndexes.length) return ''

  const columnIds = source.columnIds.slice(Math.min(...columnIndexes), Math.max(...columnIndexes) + 1)
  const lines = rows.slice(Math.min(...rowIndexes), Math.max(...rowIndexes) + 1).map((row) =>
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
