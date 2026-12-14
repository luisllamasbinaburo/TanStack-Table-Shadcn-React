import { createStore, type StoreApi } from 'zustand'
import type {
  ColumnFiltersState,
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingInfoState,
  ColumnSizingState,
  ExpandedState,
  GroupingState,
  PaginationState,
  SortingState,
  VisibilityState,
} from '@tanstack/react-table'
import type { DataGridCellPosition, DataGridFilterOperator, DataGridPendingEdit } from './types'

/**
 * Estado completo de una instancia del grid. Cada `<DataGrid>` crea su propio store
 * (zustand vanilla + contexto), de modo que varias rejillas conviven sin compartir estado.
 */
export interface DataGridState<TData extends object = object> {
  /** Copia de trabajo de `props.data`. */
  data: TData[]
  hydrating: boolean

  /* Estado de TanStack Table */
  sorting: SortingState
  columnFilters: ColumnFiltersState
  columnVisibility: VisibilityState
  grouping: GroupingState
  expanded: ExpandedState
  columnSizing: ColumnSizingState
  columnSizingInfo: ColumnSizingInfoState
  columnOrder: ColumnOrderState
  columnPinning: ColumnPinningState
  pagination: PaginationState
  globalFilter: string

  /* Busqueda global (input con debounce) */
  globalFilterInput: string

  /* Seleccion */
  selectedRows: Set<string>
  selectedCells: Set<string>
  anchorCell: DataGridCellPosition | null
  focusCell: DataGridCellPosition | null
  anchorRowId: string | null

  /* Edicion */
  editingCell: DataGridCellPosition | null
  editDraft: string
  editError: string
  editValidationPending: boolean
  pendingEdits: Map<string, DataGridPendingEdit<TData>>
  isSavingEdits: boolean
  saveError: string

  /* Panel de filtro */
  openFilterId: string | null
  optionSearch: Record<string, string>
  selectedOperators: Record<string, DataGridFilterOperator>

  /* Menus contextuales */
  contextTarget: DataGridCellPosition | null
  headerMenuColumnId: string | null

  /* Reordenacion de columnas */
  draggedColumnId: string | null
  dropTargetColumnId: string | null
  dropPosition: 'left' | 'right' | null
}

export type DataGridStore<TData extends object = object> = StoreApi<DataGridState<TData>>

export const emptyColumnSizingInfo: ColumnSizingInfoState = {
  columnSizingStart: [],
  deltaOffset: null,
  deltaPercentage: null,
  isResizingColumn: false,
  startOffset: null,
  startSize: null,
}

export function createDataGridStore<TData extends object>(
  initial: Pick<DataGridState<TData>,
    | 'data' | 'sorting' | 'columnFilters' | 'columnVisibility' | 'grouping' | 'expanded'
    | 'columnSizing' | 'columnOrder' | 'columnPinning' | 'pagination' | 'globalFilter'>
) {
  return createStore<DataGridState<TData>>()(() => ({
    ...initial,
    hydrating: true,
    columnSizingInfo: emptyColumnSizingInfo,
    globalFilterInput: initial.globalFilter,
    selectedRows: new Set(),
    selectedCells: new Set(),
    anchorCell: null,
    focusCell: null,
    anchorRowId: null,
    editingCell: null,
    editDraft: '',
    editError: '',
    editValidationPending: false,
    pendingEdits: new Map(),
    isSavingEdits: false,
    saveError: '',
    openFilterId: null,
    optionSearch: {},
    selectedOperators: {},
    contextTarget: null,
    headerMenuColumnId: null,
    draggedColumnId: null,
    dropTargetColumnId: null,
    dropPosition: null,
  }))
}
