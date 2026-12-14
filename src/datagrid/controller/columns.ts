import type { DragEvent as ReactDragEvent } from 'react'
import type { Column } from '@tanstack/react-table'
import { SELECT_COLUMN_ID } from '../utils/columnDefs'
import type { GridRuntime } from './runtime'

const COLUMN_MIME = 'application/x-data-grid-column'

/** Acciones de columna: menu de cabecera, autoajuste, reordenacion y agrupacion por arrastre. */
export function createColumnActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store, table } = grid

  function measureWidth(column: Column<TData, unknown>) {
    const cells = Array.from(grid.rootRef.current?.querySelectorAll<HTMLElement>('[data-column-id]') ?? [])
      .filter((element) => element.dataset.columnId === column.id)
    const context = document.createElement('canvas').getContext('2d')
    const widths = cells.map((element) => {
      const style = window.getComputedStyle(element)
      if (context) context.font = style.font
      const textWidth = context?.measureText(element.textContent?.trim() ?? '').width ?? 0
      const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
      return Math.ceil(textWidth + padding + (element.tagName === 'TH' ? 64 : 12))
    })
    const min = column.columnDef.minSize ?? 20
    return Math.min(Math.max(min, ...widths), column.columnDef.maxSize ?? Number.MAX_SAFE_INTEGER)
  }

  function toggleGrouping(columnId: string) {
    table.setGrouping((old) => old.includes(columnId) ? old.filter((id) => id !== columnId) : [...old, columnId])
  }

  function resetReorder() {
    store.setState({ draggedColumnId: null, dropTargetColumnId: null, dropPosition: null })
  }

  return {
    toggleGrouping,
    removeGrouping: (columnId: string) => table.setGrouping((old) => old.filter((id) => id !== columnId)),
    getGroupingLabel: (columnId: string) =>
      grid.config.groupableOptions.find((option) => option.value === columnId)?.label ?? grid.config.labels[columnId],

    autosize(column: Column<TData, unknown>, allColumns = false) {
      const columns = allColumns
        ? table.getAllLeafColumns().filter((item) => item.id !== SELECT_COLUMN_ID && item.getIsVisible())
        : [column]
      const measured = Object.fromEntries(columns.map((item) => [item.id, measureWidth(item)]))
      grid.setControlled('columnSizing', (current) => ({ ...current, ...measured }))
    },

    canDrag: (column: Column<TData, unknown>) =>
      column.id !== SELECT_COLUMN_ID && (grid.options.enableColumnReorder || column.getCanGroup()) && !column.columns.length,

    dragStart(event: ReactDragEvent, column: Column<TData, unknown>) {
      if (column.id === SELECT_COLUMN_ID || (!grid.options.enableColumnReorder && !column.getCanGroup())) {
        event.preventDefault()
        return
      }
      event.dataTransfer.setData('text/plain', column.id)
      event.dataTransfer.setData(COLUMN_MIME, column.id)
      event.dataTransfer.effectAllowed = 'copyMove'
      store.setState({ draggedColumnId: column.id })
    },

    dragOver(event: ReactDragEvent, target: Column<TData, unknown>) {
      const { draggedColumnId } = store.getState()
      if (!grid.options.enableColumnReorder || !draggedColumnId || draggedColumnId === target.id || target.id === SELECT_COLUMN_ID) return
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      const dropPosition = event.clientX < rect.left + rect.width / 2 ? 'left' : 'right'
      const state = store.getState()
      if (state.dropTargetColumnId !== target.id || state.dropPosition !== dropPosition) {
        store.setState({ dropTargetColumnId: target.id, dropPosition })
      }
    },

    dragLeave(event: ReactDragEvent) {
      const related = event.relatedTarget as Node | null
      if (related && event.currentTarget.contains(related)) return
      store.setState({ dropTargetColumnId: null, dropPosition: null })
    },

    drop(event: ReactDragEvent, target: Column<TData, unknown>) {
      if (!grid.options.enableColumnReorder) return
      event.preventDefault()
      const { draggedColumnId: sourceId, dropPosition, columnOrder } = store.getState()
      resetReorder()
      if (!sourceId || sourceId === target.id || target.id === SELECT_COLUMN_ID) return

      const leafIds = table.getAllLeafColumns().map((column) => column.id).filter((id) => id !== SELECT_COLUMN_ID)
      const remaining = (columnOrder.length ? columnOrder : leafIds).filter((id) => id !== sourceId)
      const targetIndex = remaining.indexOf(target.id)
      const insertAt = dropPosition === 'left' ? targetIndex : targetIndex + 1
      grid.setControlled('columnOrder', [...remaining.slice(0, insertAt), sourceId, ...remaining.slice(insertAt)])
      requestAnimationFrame(() => table.resetColumnSizing())
    },

    resetReorder,

    /** Soltar una cabecera en la barra de agrupacion. */
    groupDrop(event: ReactDragEvent) {
      event.preventDefault()
      const columnId = event.dataTransfer.getData(COLUMN_MIME) || event.dataTransfer.getData('text/plain')
      if (!columnId || !grid.config.groupableOptions.some((option) => option.value === columnId)) return
      table.setGrouping((old) => old.includes(columnId) ? old : [...old, columnId])
    },
  }
}
