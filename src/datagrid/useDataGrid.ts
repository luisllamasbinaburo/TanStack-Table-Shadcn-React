import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  functionalUpdate,
  getCoreRowModel,
  getExpandedRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getGroupedRowModel,
  getSortedRowModel,
  useReactTable,
  type PaginationState,
  type Row,
  type Table,
  type Updater,
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { createDataGridStore, type DataGridState } from './store'
import { defaultI18n } from './i18n'
import { createExcelFilter, createTextContainsFilter } from './filters'
import type { DataGridProps } from './types'
import { createColumnConfig } from './utils/columnConfig'
import { createColumnDefs, getDisplayColumns, SELECT_COLUMN_ID } from './utils/columnDefs'
import { createFormatters } from './utils/formatters'
import { cloneRows, createRowIdIndex, resolveRowId } from './utils/rows'
import { cellKey, parseCellKey } from './utils/selection'
import { createSelectionActions } from './controller/selection'
import { createEditingActions } from './controller/editing'
import { createFilterActions } from './controller/filters'
import { createKeyboardActions } from './controller/keyboard'
import { createColumnActions } from './controller/columns'
import { createCommandActions } from './controller/commands'
import type { ControlledKey, GridOptions, GridRuntime, GridTransient, GridView } from './controller/runtime'

const ROW_HEIGHT = { large: 52, normal: 44, dense: 34 } as const
const DEFAULT_PAGE_SIZE = 100
const DEFAULT_PAGE_SIZE_OPTIONS = [25, 50, 100, 250, 500]

const CALLBACKS = {
  sorting: 'onSortingChange',
  columnFilters: 'onColumnFiltersChange',
  columnVisibility: 'onColumnVisibilityChange',
  grouping: 'onGroupingChange',
  expanded: 'onExpandedChange',
  columnSizing: 'onColumnSizingChange',
  columnOrder: 'onColumnOrderChange',
  globalFilter: 'onGlobalFilterChange',
  pagination: 'onPaginationChange',
} as const satisfies Record<ControlledKey, keyof DataGridProps>

/* ── Persistencia en localStorage ──────────────────────────────────────────── */

function createStorage(storageKey: string | undefined) {
  const key = (suffix: string) => storageKey ? `dg:${storageKey}:${suffix}` : ''
  return {
    load<T>(suffix: string): T | undefined {
      try {
        const raw = key(suffix) && localStorage.getItem(key(suffix))
        return raw ? JSON.parse(raw) : undefined
      } catch { return undefined }
    },
    save(suffix: string, value: unknown) {
      try { if (key(suffix)) localStorage.setItem(key(suffix), JSON.stringify(value)) } catch { /* cuota o modo privado */ }
    },
    remove(suffix: string) {
      try { if (key(suffix)) localStorage.removeItem(key(suffix)) } catch { /* idem */ }
    },
  }
}

/* ── Estado inicial (tambien usado por los resets) ─────────────────────────── */

function getInitialState<TData extends object>(props: DataGridProps<TData>) {
  return {
    sorting: [...(props.initialSorting ?? [])],
    columnFilters: [...(props.initialColumnFilters ?? [])],
    columnVisibility: { ...props.initialColumnVisibility },
    grouping: [...(props.initialGrouping ?? [])],
    expanded: props.initialGrouping?.length ? true as const : {},
    pagination: { pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE, ...props.initialPagination } as PaginationState,
    columnPinning: { left: props.selectionMode === 'none' ? [] : [SELECT_COLUMN_ID], right: [] },
  }
}

/* ── Filas visibles ───────────────────────────────────────────────────────── */

/** Pagina sobre filas de datos manteniendo visibles las filas de grupo que intersectan la pagina. */
function getGroupedPageRows<TData extends object>(rows: Row<TData>[], pageStart: number, pageEnd: number) {
  const pageRows: Row<TData>[] = []
  let dataIndex = 0

  const visit = (items: Row<TData>[]) => {
    for (const row of items) {
      if (!row.getIsGrouped()) {
        if (dataIndex >= pageStart && dataIndex < pageEnd) pageRows.push(row)
        dataIndex += 1
        continue
      }
      const leafCount = row.getLeafRows().length
      const intersects = dataIndex < pageEnd && dataIndex + leafCount > pageStart
      if (intersects) pageRows.push(row)
      if (intersects && row.getIsExpanded()) visit(row.subRows)
      else dataIndex += leafCount
    }
  }

  visit(rows)
  return pageRows
}

function buildView<TData extends object>(
  table: Table<TData>,
  pagination: PaginationState,
  isPaginated: boolean,
  localData: TData[],
  rowKey: DataGridProps<TData>['rowKey']
): GridView<TData> {
  const prePagination = table.getPrePaginationRowModel()
  const filteredCount = table.getFilteredRowModel().flatRows.length
  const pageCount = Math.max(1, Math.ceil(filteredCount / pagination.pageSize))
  const pageStart = pagination.pageIndex * pagination.pageSize
  const pageEnd = pageStart + pagination.pageSize

  const visibleRows = !isPaginated
    ? prePagination.rows
    : table.getState().grouping.length
      ? getGroupedPageRows(table.getPreExpandedRowModel().rows, pageStart, pageEnd)
      : prePagination.rows.slice(pageStart, pageEnd)
  const visibleDataRows = visibleRows.filter((row) => !row.getIsGrouped())
  const offset = isPaginated ? pageStart : 0

  return {
    visibleRows,
    visibleDataRows,
    allFilteredDataRows: prePagination.flatRows.filter((row) => !row.getIsGrouped()),
    visibleRowIds: visibleDataRows.map((row) => row.id),
    visibleRowIdIndex: new Map(visibleDataRows.map((row, index) => [row.id, index])),
    displayRowIdIndex: new Map(visibleRows.map((row, index) => [row.id, index])),
    rowNumberById: new Map(visibleDataRows.map((row, index) => [row.id, offset + index + 1])),
    visibleDataColumnIds: getDisplayColumns(table).map((column) => column.id).filter((id) => id !== SELECT_COLUMN_ID),
    filteredCount,
    pageCount,
    currentPage: Math.min(pagination.pageIndex + 1, pageCount),
    localRowIdIndex: createRowIdIndex(localData, rowKey),
  }
}

/* ── Hook principal ───────────────────────────────────────────────────────── */

/**
 * Orquesta el grid: crea el store zustand de la instancia, la tabla de TanStack, la virtualizacion
 * y las acciones. Devuelve el `GridRuntime` que se comparte por contexto con los subcomponentes.
 */
export function useDataGrid<TData extends object>(props: DataGridProps<TData>): GridRuntime<TData> {
  const i18n = useMemo(() => ({ ...defaultI18n, ...props.i18n }), [props.i18n])
  const density = props.density ?? 'normal'
  const options: GridOptions = {
    selectionMode: props.selectionMode ?? 'row',
    toolbarMode: props.toolbarMode ?? 'default',
    density,
    rowHeight: props.rowHeight ?? ROW_HEIGHT[density],
    editMode: props.editMode ?? 'buffered',
    isPaginated: (props.paginationMode ?? 'paginated') === 'paginated',
    enableColumnReorder: props.enableColumnReorder ?? false,
    pageSizeOptions: props.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS,
    globalFilterDebounceMs: props.globalFilterDebounceMs ?? 250,
  }
  const storage = useMemo(() => createStorage(props.storageKey), [props.storageKey])

  const [store] = useState(() => {
    const initial = getInitialState(props)
    return createDataGridStore<TData>({
      data: cloneRows(props.data),
      sorting: props.sorting ?? initial.sorting,
      columnFilters: props.columnFilters ?? initial.columnFilters,
      columnVisibility: props.columnVisibility ?? initial.columnVisibility,
      grouping: props.grouping ?? initial.grouping,
      expanded: props.expanded ?? initial.expanded,
      columnSizing: props.columnSizing ?? storage.load('columnSizing') ?? {},
      columnOrder: props.columnOrder ?? storage.load('columnOrder') ?? [...(props.initialColumnOrder ?? [])],
      columnPinning: initial.columnPinning,
      pagination: props.pagination ?? initial.pagination,
      globalFilter: props.globalFilter ?? '',
    })
  })
  const transient = useRef<GridTransient>({
    drag: null, globalFilterTimer: null, syncingSelection: false, savingKeys: new Set(), emittedData: null,
  }).current
  const rootRef = useRef<HTMLDivElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const gridId = `data-grid-${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  const state = useStore(store, useShallow((s: DataGridState<TData>) => ({
    data: s.data,
    sorting: s.sorting,
    columnFilters: s.columnFilters,
    columnVisibility: s.columnVisibility,
    grouping: s.grouping,
    expanded: s.expanded,
    columnSizing: s.columnSizing,
    columnSizingInfo: s.columnSizingInfo,
    columnOrder: s.columnOrder,
    columnPinning: s.columnPinning,
    pagination: s.pagination,
    globalFilter: s.globalFilter,
  })))

  /* Columnas y formato */
  const facetOptionLimit = props.facetOptionLimit ?? 250
  const config = useMemo(
    () => createColumnConfig(props.columns, state.data, facetOptionLimit),
    [props.columns, state.data, facetOptionLimit]
  )
  const fmt = useMemo(
    () => createFormatters(props.locale ?? 'es-ES', props.currency ?? 'USD', config),
    [props.locale, props.currency, config]
  )
  const configRef = useRef(config)
  configRef.current = config
  const filterFns = useMemo(() => ({
    global: createTextContainsFilter<TData>(),
    excel: createExcelFilter<TData>(
      (columnId) => configRef.current.isNumericFilterColumn(columnId),
      (columnId) => configRef.current.isDateFilterColumn(columnId)
    ),
  }), [])
  const columnDefs = useMemo(() => createColumnDefs(props.columns, {
    selectionMode: options.selectionMode,
    flattenGroups: options.enableColumnReorder,
    filterFn: filterFns.excel,
  }), [props.columns, options.selectionMode, options.enableColumnReorder, filterFns])

  /* Estado controlable: actualiza el store y notifica `onXChange` */
  function setControlled<K extends ControlledKey>(key: K, updater: Updater<DataGridState<TData>[K]>) {
    const next = functionalUpdate(updater, store.getState()[key])
    store.setState({ [key]: next } as Partial<DataGridState<TData>>)
    const callback = props[CALLBACKS[key]] as ((value: unknown) => void) | undefined
    callback?.(next)
  }
  const resetPageIndex = () => {
    if (options.isPaginated) setControlled('pagination', (current) => ({ ...current, pageIndex: 0 }))
  }

  const columnOrder = options.enableColumnReorder && state.columnOrder.length
    ? state.columnOrder[0] === SELECT_COLUMN_ID ? state.columnOrder : [SELECT_COLUMN_ID, ...state.columnOrder]
    : []

  const table = useReactTable<TData>({
    data: state.data,
    columns: columnDefs,
    state: {
      sorting: state.sorting,
      columnFilters: state.columnFilters,
      columnVisibility: state.columnVisibility,
      grouping: state.grouping,
      expanded: state.expanded,
      columnSizing: state.columnSizing,
      columnSizingInfo: state.columnSizingInfo,
      columnOrder,
      columnPinning: state.columnPinning,
      globalFilter: state.globalFilter,
    },
    initialState: { columnOrder: props.initialColumnOrder },
    columnResizeMode: 'onChange',
    groupedColumnMode: 'remove',
    manualPagination: true,
    autoResetPageIndex: false,
    autoResetExpanded: false,
    getRowId: (row, index) => String(resolveRowId(row, index, props.rowKey)),
    globalFilterFn: filterFns.global,
    onSortingChange: (updater) => { setControlled('sorting', updater); resetPageIndex() },
    onColumnFiltersChange: (updater) => { setControlled('columnFilters', updater); resetPageIndex() },
    onColumnVisibilityChange: (updater) => setControlled('columnVisibility', updater),
    onGroupingChange: (updater) => {
      const grouping = functionalUpdate(updater, store.getState().grouping)
      setControlled('grouping', grouping)
      setControlled('expanded', grouping.length ? true : {})
      resetPageIndex()
    },
    onExpandedChange: (updater) => setControlled('expanded', updater),
    onColumnSizingChange: (updater) => setControlled('columnSizing', updater),
    onColumnSizingInfoChange: (updater) =>
      store.setState((s) => ({ columnSizingInfo: functionalUpdate(updater, s.columnSizingInfo) })),
    onColumnPinningChange: (updater) =>
      store.setState((s) => ({ columnPinning: functionalUpdate(updater, s.columnPinning) })),
    onColumnOrderChange: (updater) => { if (options.enableColumnReorder) setControlled('columnOrder', updater) },
    onGlobalFilterChange: (value) => setControlled('globalFilter', String(value ?? '')),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
  })

  const prePaginationModel = table.getPrePaginationRowModel()
  const visibleLeafColumns = table.getVisibleLeafColumns()
  const view = useMemo(
    () => buildView(table, state.pagination, options.isPaginated, state.data, props.rowKey),
    [prePaginationModel, visibleLeafColumns, state.pagination, options.isPaginated, state.data, props.rowKey]
  )

  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: view.visibleRows.length,
    getScrollElement: () => shellRef.current,
    estimateSize: () => options.rowHeight,
    overscan: 14,
  })

  /* ── Runtime compartido ─────────────────────────────────────────────────── */
  type ActionGroups = 'selection' | 'editing' | 'filters' | 'keyboard' | 'columns' | 'commands'
  const base: Omit<GridRuntime<TData>, ActionGroups> = {
    props,
    i18n,
    store,
    table,
    config,
    fmt,
    view,
    options,
    virtualizer,
    rootRef,
    shellRef,
    gridId,
    transient,
    setControlled,
    focusGrid: () => rootRef.current?.focus({ preventScroll: true }),
    getRenderedCellValue: (row, columnId, pending = store.getState().pendingEdits) => {
      const change = pending.get(cellKey(row.id, columnId))
      return change ? change.value : row.getValue(columnId)
    },
    isReadonlyCell: (row, columnId) => {
      const column = config.get(columnId)
      if (!column) return true
      const value = row.getValue(columnId)
      const resolve = (flag: typeof props.readonly) =>
        typeof flag === 'function' ? flag({ column, row: row.original, value }) : flag
      return Boolean(resolve(props.readonly) || resolve(column.readonly))
    },
  }
  // Las acciones se crean sobre el mismo objeto para poder referenciarse entre si (p. ej. editar -> mover).
  const grid = base as GridRuntime<TData>
  grid.selection = createSelectionActions(grid)
  grid.editing = createEditingActions(grid)
  grid.filters = createFilterActions(grid)
  grid.keyboard = createKeyboardActions(grid)
  grid.columns = createColumnActions(grid)
  grid.commands = {
    ...createCommandActions(grid),
    resetColumns() {
      storage.remove('columnSizing')
      storage.remove('columnOrder')
      table.resetColumnOrder()
      table.resetColumnSizing()
    },
    resetTable() {
      const initial = getInitialState(props)
      grid.filters.resetUiState()
      setControlled('globalFilter', '')
      setControlled('sorting', initial.sorting)
      setControlled('columnFilters', initial.columnFilters)
      setControlled('columnVisibility', initial.columnVisibility)
      setControlled('grouping', initial.grouping)
      setControlled('expanded', initial.expanded)
      setControlled('pagination', initial.pagination)
      store.setState({ selectedRows: new Set(), selectedCells: new Set(), columnPinning: initial.columnPinning })
    },
  }

  const gridRef = useRef(grid)
  useLayoutEffect(() => { gridRef.current = grid })

  /* ── Sincronizacion de props controladas ────────────────────────────────── */
  useControlledProp(store, 'sorting', props.sorting)
  useControlledProp(store, 'columnFilters', props.columnFilters)
  useControlledProp(store, 'columnVisibility', props.columnVisibility)
  useControlledProp(store, 'grouping', props.grouping)
  useControlledProp(store, 'expanded', props.expanded)
  useControlledProp(store, 'columnSizing', props.columnSizing)
  useControlledProp(store, 'columnOrder', props.columnOrder)
  useControlledProp(store, 'pagination', props.pagination)

  useEffect(() => {
    if (props.globalFilter === undefined) return
    const globalFilter = props.globalFilter
    store.setState((s) => ({
      globalFilter,
      globalFilterInput: transient.globalFilterTimer ? s.globalFilterInput : globalFilter,
    }))
  }, [store, transient, props.globalFilter])

  useEffect(() => {
    if (!props.selection) return
    const { selectedRows, selectedCells } = store.getState()
    if (selectedRows.size === props.selection.rowIds.length
      && selectedCells.size === props.selection.cells.length
      && props.selection.rowIds.every(id => selectedRows.has(id))
      && props.selection.cells.every(cell => selectedCells.has(cellKey(cell.rowId, cell.columnId)))) return
    transient.syncingSelection = true
    store.setState({
      selectedRows: new Set(props.selection.rowIds),
      selectedCells: new Set(props.selection.cells.map((cell) => cellKey(cell.rowId, cell.columnId))),
    })
    transient.syncingSelection = false
  }, [store, transient, props.selection])

  /* Conserva las ediciones por clave estable al recibir datos externos. */
  const lastData = useRef(props.data)
  useEffect(() => {
    if (lastData.current === props.data) return
    lastData.current = props.data
    /* Eco de nuestro propio `onDataChange` (p. ej. tras guardar): el estado local ya esta al dia. */
    const echo = props.data === transient.emittedData
    transient.emittedData = null
    if (echo) {
      store.setState({ hydrating: false })
      return
    }
    const { selectedRows, selectedCells } = store.getState()
    const controlled = gridRef.current.props.selection !== undefined
    store.setState({
      ...gridRef.current.editing.reconcile(cloneRows(props.data)),
      hydrating: true,
      selectedRows: controlled || !selectedRows.size ? selectedRows : new Set(),
      selectedCells: controlled || !selectedCells.size ? selectedCells : new Set(),
      focusCell: null,
      anchorCell: null,
    })
    const frame = requestAnimationFrame(() => {
      gridRef.current.virtualizer.scrollToIndex(0)
      store.setState({ hydrating: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [store, transient, props.data])

  /* ── Efectos de ciclo de vida ───────────────────────────────────────────── */
  useEffect(() => {
    const frame = requestAnimationFrame(() => store.setState({ hydrating: false }))
    const endDrag = () => gridRef.current.selection.endDrag()
    document.addEventListener('pointerup', endDrag)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('pointerup', endDrag)
      gridRef.current.filters.cancelGlobalFilterTimer()
    }
  }, [store])

  /* Emision de seleccion y persistencia de columnas */
  useEffect(() => store.subscribe((next, prev) => {
    if ((next.selectedRows !== prev.selectedRows || next.selectedCells !== prev.selectedCells) && !transient.syncingSelection) {
      gridRef.current.props.onSelectionChange?.({
        rowIds: Array.from(next.selectedRows),
        cells: Array.from(next.selectedCells, parseCellKey),
      })
    }
    if (next.columnSizing !== prev.columnSizing) storage.save('columnSizing', next.columnSizing)
    if (next.columnOrder !== prev.columnOrder) storage.save('columnOrder', next.columnOrder)
  }), [store, storage, transient])

  useEffect(() => { virtualizer.measure() }, [virtualizer, options.rowHeight])
  useEffect(() => { virtualizer.scrollToIndex(0) }, [virtualizer, state.pagination])

  useEffect(() => {
    if (state.pagination.pageIndex >= view.pageCount) gridRef.current.commands.setPageIndex(view.pageCount - 1)
  }, [state.pagination.pageIndex, view.pageCount])

  const lastSelectionMode = useRef(options.selectionMode)
  useEffect(() => {
    if (lastSelectionMode.current === options.selectionMode) return
    lastSelectionMode.current = options.selectionMode
    gridRef.current.selection.clear()
    store.setState({ columnPinning: getInitialState(gridRef.current.props).columnPinning })
  }, [store, options.selectionMode])

  return grid
}

function useControlledProp<TData extends object, K extends ControlledKey>(
  store: ReturnType<typeof createDataGridStore<TData>>,
  key: K,
  value: DataGridState<TData>[K] | undefined
) {
  useEffect(() => {
    if (value !== undefined) store.setState({ [key]: value } as Partial<DataGridState<TData>>)
  }, [store, key, value])
}
