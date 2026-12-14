import type { Row } from '@tanstack/react-table'
import type { DataGridTone } from '../types'
import { parseDateValue } from '../filters'
import type { ColumnConfig } from './columnConfig'

/** Formateo de valores de celda (port de `useDataGridFormatters`). */
export function createFormatters<TData extends object>(
  locale: string,
  currency: string,
  config: ColumnConfig<TData>
) {
  const currencyFormatter = new Intl.NumberFormat(locale, { style: 'currency', currency })
  const numberFormatter = new Intl.NumberFormat(locale)
  const dateFormatter = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' })

  const formatNumber = (value: number) => numberFormatter.format(value)

  function formatCellValue(columnId: string, value: unknown, row?: TData) {
    if (value == null || value === '') return '-'
    const column = config.get(columnId)

    if (column?.format) return column.format({ column, row, value })
    if (column?.type === 'currency') return currencyFormatter.format(Number(value))
    if (column?.type === 'number') return formatNumber(Number(value))
    if (column?.type === 'date') {
      const timestamp = parseDateValue(value)
      return timestamp == null ? String(value) : dateFormatter.format(new Date(timestamp))
    }
    return String(value)
  }

  function formatClipboardValue(columnId: string, value: unknown, row?: TData) {
    const column = config.get(columnId)
    return column?.clipboardFormat
      ? column.clipboardFormat({ column, row, value })
      : formatCellValue(columnId, value, row)
  }

  function getAggregatedValue(columnId: string, value: unknown) {
    const column = config.get(columnId)
    if (column?.aggregateFormat) return column.aggregateFormat({ column, value })
    if (Array.isArray(column?.aggregation)) return String(value)
    if (column?.aggregation === 'count') return formatNumber(Number(value))
    return formatCellValue(columnId, value)
  }

  function getSkeletonWidth(columnId: string, index: number) {
    const width = config.get(columnId)?.skeletonWidth
    if (typeof width === 'function') return width(index)
    if (typeof width === 'string') return width
    return config.isNumericColumn(columnId) ? `${42 + (index % 3) * 8}%` : `${50 + (index % 5) * 6}%`
  }

  function getCellTone(columnId: string, value: unknown, row: TData): DataGridTone {
    const column = config.get(columnId)
    return column?.getTone?.({ column, row, value }) ?? 'secondary'
  }

  function getAvatarText(columnId: string, value: unknown, row: TData) {
    const column = config.get(columnId)
    const text = column?.getAvatarText?.({ column, row, value }) ?? String(value ?? '')
    return text.slice(0, 2).toUpperCase()
  }

  function getMeterWidth(columnId: string, value: unknown) {
    const max = config.get(columnId)?.meterMax ?? 100
    const numericValue = Number(value)
    if (!Number.isFinite(numericValue) || max <= 0) return '0%'
    return `${Math.min(Math.max(numericValue / max, 0), 1) * 100}%`
  }

  function getGroupedCellLabel(row: Row<TData>, columnId: string) {
    const groupPath = [...row.getParentRows(), row].filter((groupRow) => groupRow.getIsGrouped())
    if (!groupPath.length) return formatCellValue(columnId, row.getValue(columnId), row.original)

    return groupPath.map((groupRow) => {
      const groupColumnId = groupRow.groupingColumnId ?? columnId
      const value = groupRow.groupingValue ?? groupRow.getValue(groupColumnId)
      return formatCellValue(groupColumnId, value, groupRow.original)
    }).join(' > ')
  }

  return {
    formatNumber,
    formatCellValue,
    formatClipboardValue,
    getAggregatedValue,
    getSkeletonWidth,
    getColumnDisplay: (columnId: string) => config.get(columnId)?.display ?? 'text',
    getCellTone,
    getAvatarText,
    getMeterWidth,
    getGroupedCellLabel,
  }
}

export type Formatters<TData extends object> = ReturnType<typeof createFormatters<TData>>
