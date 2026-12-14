import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Row } from '@tanstack/react-table'
import type { DataGridCellPosition } from '../types'
import { SELECT_COLUMN_ID } from '../utils/columnDefs'
import { cellKey, getCellRange, getRowRange, INTERACTIVE_SELECTOR } from '../utils/selection'
import type { GridRuntime } from './runtime'

const emptySelection = () => ({ selectedRows: new Set<string>(), selectedCells: new Set<string>() })

function toggled(source: Set<string>, value: string) {
  const next = new Set(source)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

/** Seleccion de celdas y filas con raton, arrastre, Ctrl y Shift (port de `useDataGridSelection`). */
export function createSelectionActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store, transient } = grid
  const cellRange = (start: DataGridCellPosition, end: DataGridCellPosition) =>
    getCellRange(grid.view.visibleRowIds, grid.view.visibleRowIdIndex, grid.view.visibleDataColumnIds, start, end)
  const rowRange = (startRowId: string, endRowId: string) =>
    getRowRange(grid.view.visibleRowIds, grid.view.visibleRowIdIndex, startRowId, endRowId)

  function clear() {
    store.setState({ ...emptySelection(), focusCell: null, anchorCell: null })
  }

  function applyCellRange(end: DataGridCellPosition) {
    const drag = transient.drag
    if (drag?.mode !== 'cell') return
    const range = cellRange(drag.anchor, end)
    store.setState({
      selectedRows: new Set(),
      selectedCells: drag.additive ? new Set([...drag.baseCells, ...range]) : range,
    })
  }

  /** En pantallas tactiles `pointerenter` no se dispara durante el arrastre: se sigue el dedo. */
  function trackTouchDrag() {
    const controller = new AbortController()
    window.addEventListener('pointermove', (event) => {
      const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('td[data-row-id]')
      const rowId = cell?.dataset.rowId
      const columnId = cell?.dataset.columnId
      if (rowId && columnId) applyCellRange({ rowId, columnId })
    }, { signal: controller.signal })
    window.addEventListener('pointerup', () => controller.abort(), { once: true })
    window.addEventListener('pointercancel', () => controller.abort(), { once: true })
  }

  function cellPointerDown(event: ReactPointerEvent, row: Row<TData>, columnId: string) {
    if (event.button !== 0 || columnId === SELECT_COLUMN_ID) return
    if ((event.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return

    event.preventDefault()
    grid.focusGrid()

    const { selectedCells, anchorCell } = store.getState()
    const position = { rowId: row.id, columnId }
    const key = cellKey(row.id, columnId)
    const additive = event.ctrlKey || event.metaKey
    const shift = event.shiftKey && anchorCell
    const anchor = shift ? anchorCell : position

    store.setState({
      selectedRows: new Set(),
      selectedCells: shift ? cellRange(anchorCell, position) : additive ? toggled(selectedCells, key) : new Set([key]),
      anchorCell: anchor,
      focusCell: position,
    })
    transient.drag = { mode: 'cell', anchor, additive, baseCells: new Set(selectedCells) }

    if (event.pointerType === 'touch') trackTouchDrag()
  }

  function rowPointerDown(event: ReactPointerEvent, row: Row<TData>) {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    const isCheckbox = target.closest('.row-selector') !== null
    if (!isCheckbox && target.closest(INTERACTIVE_SELECTOR)) return

    event.preventDefault()
    grid.focusGrid()

    const { selectedRows, anchorRowId } = store.getState()
    const additive = isCheckbox || event.ctrlKey || event.metaKey
    const shift = event.shiftKey && anchorRowId
    const nextAnchor = shift ? anchorRowId : row.id

    store.setState({
      selectedCells: new Set(),
      selectedRows: shift ? rowRange(anchorRowId, row.id) : additive ? toggled(selectedRows, row.id) : new Set([row.id]),
      anchorRowId: nextAnchor,
    })
    transient.drag = { mode: 'row', anchorRowId: nextAnchor, additive, baseRows: new Set(selectedRows) }
  }

  function rowPointerEnter(row: Row<TData>) {
    const drag = transient.drag
    if (drag?.mode !== 'row') return
    const range = rowRange(drag.anchorRowId, row.id)
    store.setState({
      selectedCells: new Set(),
      selectedRows: drag.additive ? new Set([...drag.baseRows, ...range]) : range,
    })
  }

  function selectAllVisibleRows(event: ReactPointerEvent) {
    if (event.button !== 0) return
    event.preventDefault()
    grid.focusGrid()

    const ids = grid.view.visibleDataRows.map((row) => row.id)
    const { selectedRows } = store.getState()
    const allSelected = ids.length > 0 && ids.every((id) => selectedRows.has(id))
    const next = new Set(selectedRows)
    for (const id of ids) {
      if (allSelected) next.delete(id)
      else next.add(id)
    }
    store.setState({ selectedCells: new Set(), selectedRows: next })
  }

  /** Antes de abrir el menu contextual, selecciona la celda/fila bajo el cursor si no lo estaba. */
  function selectForContextMenu(target: DataGridCellPosition) {
    const mode = grid.options.selectionMode
    if (mode === 'none') return
    const { selectedRows, selectedCells } = store.getState()

    if (mode === 'row' || target.columnId === SELECT_COLUMN_ID) {
      if (selectedRows.has(target.rowId)) return
      store.setState({ selectedCells: new Set(), selectedRows: new Set([target.rowId]), anchorCell: null, focusCell: null })
      return
    }

    const key = cellKey(target.rowId, target.columnId)
    if (selectedCells.has(key) || selectedRows.has(target.rowId)) return
    store.setState({ selectedRows: new Set(), selectedCells: new Set([key]), anchorCell: target, focusCell: target })
  }

  return {
    clear,
    selectForContextMenu,
    selectAllVisibleRows,
    rowPointerDown: (event: ReactPointerEvent, row: Row<TData>) => {
      if (grid.options.selectionMode !== 'none') rowPointerDown(event, row)
    },
    rowPointerEnter: (row: Row<TData>) => {
      if (grid.options.selectionMode !== 'none') rowPointerEnter(row)
    },
    cellPointerDown: (event: ReactPointerEvent, row: Row<TData>, columnId: string) => {
      if (grid.options.selectionMode === 'cell') cellPointerDown(event, row, columnId)
      else if (grid.options.selectionMode === 'row') rowPointerDown(event, row)
    },
    cellPointerEnter: (row: Row<TData>, columnId: string) => {
      if (grid.options.selectionMode === 'cell') applyCellRange({ rowId: row.id, columnId })
      else if (grid.options.selectionMode === 'row') rowPointerEnter(row)
    },
    endDrag: () => {
      transient.drag = null
    },
    cellRange,
  }
}
