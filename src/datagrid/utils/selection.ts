import type { DataGridCellPosition } from '../types'

export function cellKey(rowId: string, columnId: string) {
  return JSON.stringify([rowId, columnId])
}

export function parseCellKey(key: string): DataGridCellPosition {
  const [rowId, columnId] = JSON.parse(key) as [string, string]
  return { rowId, columnId }
}

/** Ids consecutivos entre dos filas (incluidas), en orden visible. */
export function getRowRange(rowIds: string[], rowIndex: Map<string, number>, startRowId: string, endRowId: string) {
  const start = rowIndex.get(startRowId) ?? -1
  const end = rowIndex.get(endRowId) ?? -1
  if (start < 0 || end < 0) return new Set<string>()
  return new Set(rowIds.slice(Math.min(start, end), Math.max(start, end) + 1))
}

/** Claves de celda del rectangulo definido por dos esquinas. */
export function getCellRange(
  rowIds: string[],
  rowIndex: Map<string, number>,
  columnIds: string[],
  start: DataGridCellPosition,
  end: DataGridCellPosition
) {
  const range = new Set<string>()
  const startRow = rowIndex.get(start.rowId) ?? -1
  const endRow = rowIndex.get(end.rowId) ?? -1
  const startColumn = columnIds.indexOf(start.columnId)
  const endColumn = columnIds.indexOf(end.columnId)
  if (startRow < 0 || endRow < 0 || startColumn < 0 || endColumn < 0) return range

  for (let r = Math.min(startRow, endRow); r <= Math.max(startRow, endRow); r += 1) {
    for (let c = Math.min(startColumn, endColumn); c <= Math.max(startColumn, endColumn); c += 1) {
      range.add(cellKey(rowIds[r], columnIds[c]))
    }
  }
  return range
}

/** Clases de borde exterior de cada celda seleccionada, para dibujar el contorno del rango. */
export function getSelectionEdges(selected: Set<string>, rowIds: string[], rowIndex: Map<string, number>, columnIds: string[]) {
  const edges = new Map<string, string>()
  if (!selected.size) return edges
  const columnIndex = new Map(columnIds.map((columnId, index) => [columnId, index]))

  for (const key of selected) {
    const { rowId, columnId } = parseCellKey(key)
    const r = rowIndex.get(rowId) ?? -1
    const c = columnIndex.get(columnId) ?? -1
    if (r < 0 || c < 0) continue

    const has = (otherRow: string | undefined, otherColumn: string | undefined) =>
      Boolean(otherRow && otherColumn && selected.has(cellKey(otherRow, otherColumn)))
    const classes: string[] = []
    if (!has(rowIds[r - 1], columnId)) classes.push('cell-selection-top')
    if (!has(rowId, columnIds[c + 1])) classes.push('cell-selection-right')
    if (!has(rowIds[r + 1], columnId)) classes.push('cell-selection-bottom')
    if (!has(rowId, columnIds[c - 1])) classes.push('cell-selection-left')
    edges.set(key, classes.join(' '))
  }
  return edges
}

export const INTERACTIVE_SELECTOR = [
  'button',
  'input',
  'textarea',
  'select',
  'a[href]',
  '[contenteditable="true"]',
  '[role="combobox"]',
  '[role="listbox"]',
].join(', ')
