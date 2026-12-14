import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { DataGridCellPosition } from '../types'
import { cellKey, INTERACTIVE_SELECTOR } from '../utils/selection'
import type { GridRuntime } from './runtime'

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

/** Navegacion por teclado: flechas, Shift+flechas, Tab, Enter, Escape y Ctrl+Z (port de `useDataGridKeyboard`). */
export function createKeyboardActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store } = grid

  function moveFromCell(source: DataGridCellPosition, rowDelta: number, columnDelta: number, extend: boolean) {
    const { visibleRowIds: rowIds, visibleDataColumnIds: columnIds, visibleRowIdIndex, displayRowIdIndex } = grid.view
    const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max)
    const rowIndex = clamp(Math.max(0, visibleRowIdIndex.get(source.rowId) ?? -1) + rowDelta, rowIds.length - 1)
    const columnIndex = clamp(Math.max(0, columnIds.indexOf(source.columnId)) + columnDelta, columnIds.length - 1)
    const next = { rowId: rowIds[rowIndex], columnId: columnIds[columnIndex] }
    if (!next.rowId || !next.columnId) return

    const { anchorCell } = store.getState()
    const mode = grid.options.selectionMode

    if (mode === 'none') {
      store.setState({ focusCell: next, anchorCell: next, selectedRows: new Set(), selectedCells: new Set() })
    } else if (mode === 'row') {
      const anchorIndex = extend && anchorCell ? visibleRowIdIndex.get(anchorCell.rowId) ?? rowIndex : rowIndex
      store.setState({
        focusCell: next,
        anchorCell: extend && anchorCell ? anchorCell : next,
        selectedCells: new Set(),
        selectedRows: new Set(rowIds.slice(Math.min(anchorIndex, rowIndex), Math.max(anchorIndex, rowIndex) + 1)),
      })
    } else {
      store.setState({
        focusCell: next,
        anchorCell: extend && anchorCell ? anchorCell : next,
        selectedRows: new Set(),
        selectedCells: extend && anchorCell
          ? grid.selection.cellRange(anchorCell, next)
          : new Set([cellKey(next.rowId, next.columnId)]),
      })
    }

    grid.virtualizer.scrollToIndex(displayRowIdIndex.get(next.rowId) ?? rowIndex)
  }

  function moveActiveCell(rowDelta: number, columnDelta: number, extend: boolean) {
    const { focusCell, anchorCell } = store.getState()
    const source = focusCell ?? anchorCell
    if (source) {
      moveFromCell(source, rowDelta, columnDelta, extend)
      return
    }
    const firstRow = grid.view.visibleDataRows[0]
    const firstColumn = grid.view.visibleDataColumnIds[0]
    if (firstRow && firstColumn) moveFromCell({ rowId: firstRow.id, columnId: firstColumn }, 0, 0, false)
  }

  function handleKeyDown(event: ReactKeyboardEvent) {
    const target = event.target as HTMLElement
    if (target !== grid.rootRef.current && target.closest(INTERACTIVE_SELECTOR)) return
    const { focusCell } = store.getState()

    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      if (focusCell && store.getState().pendingEdits.has(cellKey(focusCell.rowId, focusCell.columnId))) {
        event.preventDefault()
        grid.editing.revertCellEdit(focusCell.rowId, focusCell.columnId)
      }
      return
    }

    if (event.key === 'Enter') {
      const row = focusCell && grid.view.visibleRows.find((item) => item.id === focusCell.rowId)
      if (row) {
        event.preventDefault()
        grid.editing.startCellEdit(row, focusCell.columnId)
      }
      return
    }

    if (event.key === 'Tab') {
      event.preventDefault()
      moveActiveCell(0, event.shiftKey ? -1 : 1, false)
      return
    }

    const arrow = ARROWS[event.key]
    if (arrow) {
      event.preventDefault()
      moveActiveCell(arrow[0], arrow[1], event.shiftKey)
      return
    }

    if (event.key === 'Escape') grid.selection.clear()
  }

  return { moveFromCell, handleKeyDown }
}
