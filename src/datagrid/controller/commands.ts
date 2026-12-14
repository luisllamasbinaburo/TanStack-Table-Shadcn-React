import type { ClipboardEvent as ReactClipboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import type { Row } from '@tanstack/react-table'
import { buildCellsText, buildRowsText, copyText, parseClipboardText } from '../utils/clipboard'
import { getDisplayColumns, SELECT_COLUMN_ID } from '../utils/columnDefs'
import { cellKey, INTERACTIVE_SELECTOR } from '../utils/selection'
import type { GridRuntime } from './runtime'

/** Portapapeles, exportacion, menu contextual de celda, paginacion y reset. */
export function createCommandActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store, table } = grid

  const clipboardSource = () => ({
    columnIds: grid.view.visibleDataColumnIds,
    getLabel: (columnId: string) => grid.config.labels[columnId] ?? columnId,
    getValue: (row: Row<TData>, columnId: string) =>
      grid.fmt.formatClipboardValue(columnId, grid.getRenderedCellValue(row, columnId), row.original),
  })

  function getSelectionText(includeHeaders = false) {
    const { selectedCells, selectedRows } = store.getState()
    const rows = grid.view.visibleDataRows
    return selectedCells.size
      ? buildCellsText(rows, selectedCells, clipboardSource(), includeHeaders)
      : buildRowsText(rows.filter((row) => selectedRows.has(row.id)), clipboardSource(), includeHeaders)
  }

  function getExportRows() {
    const { selectedRows, selectedCells } = store.getState()
    const filtered = table.getSortedRowModel().flatRows.filter((row) => !row.getIsGrouped())
    if (selectedRows.size) return filtered.filter((row) => selectedRows.has(row.id))
    if (selectedCells.size) {
      return grid.view.visibleDataRows.filter((row) =>
        grid.view.visibleDataColumnIds.some((columnId) => selectedCells.has(cellKey(row.id, columnId)))
      )
    }
    return filtered
  }

  function setPageIndex(pageIndex: number) {
    const clamped = Math.min(Math.max(pageIndex, 0), grid.view.pageCount - 1)
    grid.setControlled('pagination', (current) => ({ ...current, pageIndex: clamped }))
  }

  /** Celda bajo el cursor del evento `contextmenu`, o `null` si no es una celda de datos. */
  function findContextTarget(event: ReactMouseEvent) {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('td[data-row-id][data-column-id]')
    const rowId = cell?.dataset.rowId
    const columnId = cell?.dataset.columnId
    if (!rowId || !columnId || !grid.view.visibleDataRows.some((row) => row.id === rowId)) return null
    return { rowId, columnId }
  }

  return {
    getExportRows,
    handlePaste(event: ReactClipboardEvent) {
      const { anchorCell, focusCell, selectedCells, editingCell, hydrating } = store.getState()
      const start = anchorCell ?? focusCell
      if (grid.options.selectionMode !== 'cell' || editingCell || hydrating || grid.props.loading
        || !start || !selectedCells.has(cellKey(start.rowId, start.columnId))
        || (event.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return

      const { visibleRowIdIndex, visibleDataRows, visibleDataColumnIds } = grid.view
      const top = visibleRowIdIndex.get(start.rowId)
      const left = visibleDataColumnIds.indexOf(start.columnId)
      const text = event.clipboardData.getData('text/plain')
      if (!text || top == null || left < 0) return
      event.preventDefault()
      const block = parseClipboardText(text)
      if (!block || top + block.length > visibleDataRows.length
        || block.some(fields => left + fields.length > visibleDataColumnIds.length)) {
        store.setState({ saveError: grid.i18n.invalidPaste })
        return
      }
      const inputs = block.flatMap((fields, r) => {
        const row = visibleDataRows[top + r]
        return fields.flatMap((value, c) => {
          const columnId = visibleDataColumnIds[left + c]
          return grid.editing.canEditCell(row, columnId) ? [{ rowId: row.id, columnId, value }] : []
        })
      })
      return grid.editing.pasteCells(inputs)
    },
    handleCopy(event: ReactClipboardEvent) {
      if ((event.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return
      const text = getSelectionText()
      if (!text) return
      event.preventDefault()
      event.clipboardData.setData('text/plain', text)
    },
    copySelection: (includeHeaders = false) => copyText(getSelectionText(includeHeaders)),
    copyAll: (includeHeaders = false) =>
      copyText(buildRowsText(grid.view.allFilteredDataRows, clipboardSource(), includeHeaders)),

    /** La libreria de Excel se carga solo al exportar, fuera del bundle inicial. */
    async exportExcel() {
      const { selectedRows, selectedCells } = store.getState()
      const { exportToExcel } = await import('../utils/export')
      return exportToExcel({
        rows: getExportRows(),
        columns: getDisplayColumns(table).filter((column) => column.id !== SELECT_COLUMN_ID),
        selectedCells: selectedRows.size ? undefined : selectedCells,
        getValue: (row, columnId) => grid.getRenderedCellValue(row, columnId),
        getText: grid.fmt.formatClipboardValue,
        getColumn: grid.config.get,
      })
    },

    /** Abre el menu contextual de celda: devuelve `false` si el clic no fue sobre una celda. */
    openContextMenu(event: ReactMouseEvent) {
      const target = findContextTarget(event)
      if (!target) {
        event.preventDefault()
        store.setState({ contextTarget: null })
        return false
      }
      grid.filters.closeMenu()
      grid.selection.selectForContextMenu(target)
      store.setState({ contextTarget: target })
      return true
    },

    setPageIndex,
    setPageSize: (pageSize: number) => grid.setControlled('pagination', { pageIndex: 0, pageSize }),
  }
}
