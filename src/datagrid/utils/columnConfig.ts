import type {
  DataGridColumn,
  DataGridColumnDefinition,
  DataGridColumnGroup,
  DataGridFilterOperator,
  DataGridFilterType,
} from '../types'

export function isColumnGroup<TData extends object>(
  definition: DataGridColumnDefinition<TData>
): definition is DataGridColumnGroup<TData> {
  return 'columns' in definition
}

export function isColumnFilterEnabled<TData extends object>(column: DataGridColumn<TData>) {
  return column.enableFiltering !== false && column.filter !== false
}

function getDefaultFilterType<TData extends object>(column: DataGridColumn<TData>): DataGridFilterType {
  if (column.type === 'currency') return 'currency'
  if (column.type === 'number') return 'number'
  if (column.type === 'date') return 'date'
  return 'text'
}

function resolveEditorOptions<TData extends object>(column: DataGridColumn<TData>, rows: readonly TData[]) {
  const rawOptions = typeof column.editorOptions === 'function'
    ? column.editorOptions(rows)
    : column.editorOptions
  return Array.from(new Set(rawOptions ?? [])).map(String).sort((a, b) => a.localeCompare(b))
}

/** Metadatos derivados de la definicion de columnas (port de `useDataGridColumns`). */
export function createColumnConfig<TData extends object>(
  columns: DataGridColumnDefinition<TData>[],
  rows: readonly TData[],
  facetOptionLimit: number
) {
  const flat = columns.flatMap((definition) => isColumnGroup(definition) ? definition.columns : [definition])
  const byId: Record<string, DataGridColumn<TData>> = Object.fromEntries(flat.map((column) => [column.id, column]))
  const labels: Record<string, string> = Object.fromEntries(flat.map((column) => [column.id, column.header]))
  const editableIds = new Set(flat.filter((column) => column.editable).map((column) => column.id))
  const numericIds = new Set(
    flat.filter((column) => column.type === 'number' || column.type === 'currency').map((column) => column.id)
  )
  const groupableOptions = flat
    .filter((column) => column.enableGrouping)
    .map((column) => ({ label: column.header, value: column.id }))
  const editorOptionSets: Record<string, string[]> = {}
  for (const column of flat) {
    const options = resolveEditorOptions(column, rows)
    if (options.length) editorOptionSets[column.id] = options
  }

  const get = (columnId: string): DataGridColumn<TData> | undefined => byId[columnId]
  const objectFilter = (columnId: string) => {
    const filter = get(columnId)?.filter
    return filter && typeof filter === 'object' ? filter : undefined
  }

  function getFilterType(columnId: string): DataGridFilterType {
    const column = get(columnId)
    if (!column) return 'text'
    if (typeof column.filter === 'string') return column.filter
    return objectFilter(columnId)?.type ?? getDefaultFilterType(column)
  }

  const isNumericFilterColumn = (columnId: string) => {
    const type = getFilterType(columnId)
    return type === 'number' || type === 'currency'
  }

  return {
    flat,
    byId,
    labels,
    editableIds,
    numericIds,
    groupableOptions,
    editorOptionSets,
    get,
    getFilterType,
    isNumericFilterColumn,
    isDateFilterColumn: (columnId: string) => getFilterType(columnId) === 'date',
    isNumericColumn: (columnId: string) => numericIds.has(columnId),
    isFilterable: (columnId: string) => {
      const column = get(columnId)
      return Boolean(column && isColumnFilterEnabled(column))
    },
    getFilterOperators: (columnId: string): DataGridFilterOperator[] | undefined =>
      objectFilter(columnId)?.operators?.length ? objectFilter(columnId)!.operators : undefined,
    shouldShowFacetValues: (columnId: string) => objectFilter(columnId)?.enableValues !== false,
    getFacetOptionLimit: (columnId: string) => objectFilter(columnId)?.optionLimit ?? facetOptionLimit,
    getFilterPlaceholder: (columnId: string) => objectFilter(columnId)?.placeholder,
    getEditorType: (columnId: string) => {
      const column = get(columnId)
      if (column?.editor) return column.editor
      if (column?.type === 'date') return 'date'
      return numericIds.has(columnId) ? 'number' : 'text'
    },
    getEditorListId: (gridId: string, columnId: string) =>
      editorOptionSets[columnId]?.length ? `${gridId}-${columnId}-options` : undefined,
  }
}

export type ColumnConfig<TData extends object> = ReturnType<typeof createColumnConfig<TData>>
