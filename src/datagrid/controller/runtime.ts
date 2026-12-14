import { createContext, useContext, type RefObject } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { Row, Table, Updater } from '@tanstack/react-table'
import type { Virtualizer } from '@tanstack/react-virtual'
import type { DataGridState, DataGridStore } from '../store'
import type {
  DataGridCellPosition,
  DataGridDensity,
  DataGridEditMode,
  DataGridI18n,
  DataGridPendingEdit,
  DataGridProps,
  DataGridSelectionMode,
  DataGridToolbarMode,
} from '../types'
import type { ColumnConfig } from '../utils/columnConfig'
import type { Formatters } from '../utils/formatters'
import type { createSelectionActions } from './selection'
import type { createEditingActions } from './editing'
import type { createFilterActions } from './filters'
import type { createKeyboardActions } from './keyboard'
import type { createColumnActions } from './columns'
import type { createCommandActions } from './commands'

/** Filas y columnas derivadas del modelo de TanStack para el render actual. */
export interface GridView<TData extends object> {
  /** Filas renderizables de la pagina (incluye filas de grupo). */
  visibleRows: Row<TData>[]
  /** Filas de datos de la pagina (sin filas de grupo). */
  visibleDataRows: Row<TData>[]
  /** Todas las filas de datos filtradas (todas las paginas). */
  allFilteredDataRows: Row<TData>[]
  visibleRowIds: string[]
  visibleRowIdIndex: Map<string, number>
  displayRowIdIndex: Map<string, number>
  rowNumberById: Map<string, number>
  visibleDataColumnIds: string[]
  filteredCount: number
  pageCount: number
  currentPage: number
  localRowIdIndex: Map<string, number>
  sourceRowIdIndex: Map<string, number>
}

export interface GridOptions {
  selectionMode: DataGridSelectionMode
  toolbarMode: DataGridToolbarMode
  density: DataGridDensity
  rowHeight: number
  editMode: DataGridEditMode
  isPaginated: boolean
  enableColumnReorder: boolean
  pageSizeOptions: number[]
  globalFilterDebounceMs: number
}

export type ControlledKey =
  | 'sorting' | 'columnFilters' | 'columnVisibility' | 'grouping' | 'expanded'
  | 'columnSizing' | 'columnOrder' | 'globalFilter' | 'pagination'

export type DragSelection =
  | { mode: 'cell'; anchor: DataGridCellPosition; additive: boolean; baseCells: Set<string> }
  | { mode: 'row'; anchorRowId: string; additive: boolean; baseRows: Set<string> }

/** Estado mutable que no provoca renders (timers, arrastre en curso). */
export interface GridTransient {
  drag: DragSelection | null
  globalFilterTimer: ReturnType<typeof setTimeout> | null
  syncingSelection: boolean
  /** Ultimo array enviado por `onDataChange`, para no tratar su eco como datos nuevos. */
  emittedData: unknown
}

/**
 * Todo lo que un subcomponente necesita del grid: store, tabla, configuracion y acciones.
 * Se reconstruye en cada render del `<DataGrid>` y se comparte por contexto.
 */
export interface GridRuntime<TData extends object> {
  props: DataGridProps<TData>
  i18n: DataGridI18n
  store: DataGridStore<TData>
  table: Table<TData>
  config: ColumnConfig<TData>
  fmt: Formatters<TData>
  view: GridView<TData>
  options: GridOptions
  virtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>
  rootRef: RefObject<HTMLDivElement | null>
  shellRef: RefObject<HTMLDivElement | null>
  gridId: string
  transient: GridTransient

  setControlled: <K extends ControlledKey>(key: K, updater: Updater<DataGridState<TData>[K]>) => void
  focusGrid: () => void
  getRenderedCellValue: (row: Row<TData>, columnId: string, pending?: Map<string, DataGridPendingEdit<TData>>) => unknown
  isReadonlyCell: (row: Row<TData>, columnId: string) => boolean

  selection: ReturnType<typeof createSelectionActions<TData>>
  editing: ReturnType<typeof createEditingActions<TData>>
  filters: ReturnType<typeof createFilterActions<TData>>
  keyboard: ReturnType<typeof createKeyboardActions<TData>>
  columns: ReturnType<typeof createColumnActions<TData>>
  commands: ReturnType<typeof createCommandActions<TData>> & {
    resetColumns: () => void
    resetTable: () => void
  }
}

export const GridContext = createContext<GridRuntime<any> | null>(null)

export function useGrid<TData extends object = any>(): GridRuntime<TData> {
  const grid = useContext(GridContext)
  if (!grid) throw new Error('useGrid debe usarse dentro de <DataGrid>')
  return grid as GridRuntime<TData>
}

/** Suscripcion selectiva (comparacion superficial) al store del grid mas cercano. */
export function useGridState<TData extends object, TSlice>(selector: (state: DataGridState<TData>) => TSlice): TSlice {
  return useStore(useGrid<TData>().store, useShallow(selector))
}
