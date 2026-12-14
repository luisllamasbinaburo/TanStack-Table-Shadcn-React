import type { Column, Row } from '@tanstack/react-table'
import writeXlsxFile, { type Cell, type SheetData } from 'write-excel-file/browser'
import { parseDateValue } from '../filters'
import type { DataGridColumn } from '../types'
import { cellKey } from './selection'

interface ExportOptions<TData extends object> {
  /** Filas a exportar: seleccion de filas, filas con celdas seleccionadas o todas las filtradas. */
  rows: Row<TData>[]
  columns: Column<TData, unknown>[]
  /** Si hay seleccion de celdas (y no de filas) solo se exportan esas celdas. */
  selectedCells?: Set<string>
  getValue: (row: Row<TData>, columnId: string) => unknown
  getText: (columnId: string, value: unknown, row: TData) => string
  getColumn: (columnId: string) => DataGridColumn<TData> | undefined
  filename?: string
}

function getHeader<TData extends object>(column: Column<TData, unknown>) {
  return typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id
}

export async function exportToExcel<TData extends object>(options: ExportOptions<TData>) {
  const { rows, selectedCells, getValue, getText, getColumn } = options
  const columns = selectedCells?.size
    ? options.columns.filter((column) => rows.some((row) => selectedCells.has(cellKey(row.id, column.id))))
    : options.columns

  function toCell(row: Row<TData>, columnId: string): Cell {
    if (selectedCells?.size && !selectedCells.has(cellKey(row.id, columnId))) return null
    const value = getValue(row, columnId)
    if (value == null || value === '') return null
    const type = getColumn(columnId)?.type

    if (type === 'date') {
      const timestamp = parseDateValue(value)
      return timestamp == null
        ? { value: String(value), type: String, format: '@' }
        : { value: new Date(timestamp), type: Date, format: 'dd/mm/yyyy' }
    }
    if (type === 'number' || type === 'currency') {
      const number = Number(value)
      if (Number.isFinite(number)) {
        return { value: number, type: Number, format: type === 'currency' ? '#,##0.00' : '#,##0.########' }
      }
    }
    if (typeof value === 'boolean') return value
    return { value: getText(columnId, value, row.original), type: String, format: '@' }
  }

  const data: SheetData = [
    columns.map((column): Cell => ({
      value: getHeader(column),
      type: String,
      fontWeight: 'bold',
      backgroundColor: '#E8EEF6',
      alignVertical: 'center',
    })),
    ...rows.map((row) => columns.map((column) => toCell(row, column.id))),
  ]

  await writeXlsxFile(data, {
    sheet: 'Datos',
    columns: columns.map((column) => ({ width: Math.min(60, Math.max(10, Math.round(column.getSize() / 7))) })),
    stickyRowsCount: 1,
  }).toFile(options.filename ?? 'export.xlsx')
}
