import type { AggregationFnOption, ColumnDef, FilterFn, Row, Table } from '@tanstack/react-table'
import type { DataGridColumn, DataGridColumnDefinition, DataGridSelectionMode } from '../types'
import { isColumnFilterEnabled, isColumnGroup } from './columnConfig'
import { getColumnRawValue } from './rows'

export const SELECT_COLUMN_ID = '__select__'

function getAggregationFn<TData extends object>(column: DataGridColumn<TData>): AggregationFnOption<TData> | undefined {
  const aggregation = column.aggregation
  if (!aggregation) return undefined
  if (!Array.isArray(aggregation)) return aggregation

  return (columnId: string, leafRows: Row<TData>[]) => {
    const numbers = leafRows
      .map((row) => row.getValue(columnId))
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    const sum = numbers.reduce((total, value) => total + value, 0)
    const fraction = { maximumFractionDigits: 2 }

    return aggregation.map((kind) => {
      if (kind === 'count') return `${leafRows.length}`
      if (!numbers.length) return '-'
      if (kind === 'sum') return sum.toLocaleString()
      if (kind === 'mean') return (sum / numbers.length).toLocaleString(undefined, fraction)
      if (kind === 'min') return Math.min(...numbers).toLocaleString()
      if (kind === 'max') return Math.max(...numbers).toLocaleString()
      const sorted = [...numbers].sort((a, b) => a - b)
      const mid = Math.floor(sorted.length / 2)
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
      return median.toLocaleString(undefined, fraction)
    }).join(' | ')
  }
}

function createColumnDefinition<TData extends object>(
  column: DataGridColumn<TData>,
  filterFn: FilterFn<TData>
): ColumnDef<TData, unknown> {
  return {
    id: column.id,
    header: column.header,
    accessorFn: (row) => getColumnRawValue(row, column),
    size: column.size,
    minSize: column.minSize,
    maxSize: column.maxSize,
    filterFn,
    aggregationFn: getAggregationFn(column),
    enableSorting: column.enableSorting ?? true,
    sortingFn: column.sortingFn ?? (column.type === 'text' ? 'text' : 'basic'),
    enableColumnFilter: isColumnFilterEnabled(column),
    enableGrouping: column.enableGrouping ?? false,
    enableHiding: column.enableHiding ?? true,
    enableResizing: column.enableResizing ?? true,
  }
}

/** Traduce las columnas del grid a `ColumnDef` de TanStack, anteponiendo la columna de seleccion. */
export function createColumnDefs<TData extends object>(
  columns: DataGridColumnDefinition<TData>[],
  options: { selectionMode: DataGridSelectionMode; flattenGroups: boolean; filterFn: FilterFn<TData> }
): ColumnDef<TData, unknown>[] {
  const selectColumn: ColumnDef<TData, unknown>[] = options.selectionMode === 'none' ? [] : [{
    id: SELECT_COLUMN_ID,
    header: '',
    size: 44,
    minSize: 44,
    maxSize: 44,
    enableHiding: false,
    enableSorting: false,
    enableColumnFilter: false,
    enableGrouping: false,
    enableResizing: false,
    enablePinning: false,
  }]

  const dataColumns = columns.flatMap((definition): ColumnDef<TData, unknown>[] => {
    if (!isColumnGroup(definition)) return [createColumnDefinition(definition, options.filterFn)]
    const children = definition.columns.map((column) => createColumnDefinition(column, options.filterFn))
    return options.flattenGroups ? children : [{ id: definition.id, header: definition.header, columns: children }]
  })

  return [...selectColumn, ...dataColumns]
}

/** Columnas hoja visibles en el orden en que se pintan: fijadas a la izquierda, centro y fijadas a la derecha. */
export function getDisplayColumns<TData>(table: Table<TData>) {
  return [
    ...table.getLeftVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getRightVisibleLeafColumns(),
  ]
}
