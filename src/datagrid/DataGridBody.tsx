import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Cell, Row } from '@tanstack/react-table'
import { ChevronDown, ChevronRight, Undo2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { useGrid, useGridState, type GridRuntime } from './controller/runtime'
import { pinnedStyle, SelectorCheckbox } from './DataGridHeader'
import type { DataGridCellPosition, DataGridPendingEdit, DataGridTone } from './types'
import { SELECT_COLUMN_ID } from './utils/columnDefs'
import { cellKey, getSelectionEdges } from './utils/selection'

interface BodyState<TData extends object> {
  selectedRows: Set<string>
  selectedCells: Set<string>
  focusCell: DataGridCellPosition | null
  editingCell: DataGridCellPosition | null
  editDraft: string
  editError: string
  editValidationPending: boolean
  pendingEdits: Map<string, DataGridPendingEdit<TData>>
  edges: Map<string, string>
  showSkeleton: boolean
}

const BADGE_VARIANT = {
  success: 'success',
  warn: 'warning',
  danger: 'destructive',
  info: 'info',
  secondary: 'default',
} as const satisfies Record<DataGridTone, string>

const isSameCell = (cell: DataGridCellPosition | null, rowId: string, columnId: string) =>
  cell?.rowId === rowId && cell.columnId === columnId

function getRowStyle<TData extends object>(grid: GridRuntime<TData>, row: Row<TData>): CSSProperties | undefined {
  const rowStyle = grid.props.rowStyle
  const style = typeof rowStyle === 'function' ? rowStyle(row.original) : rowStyle
  const background = style?.background ?? style?.backgroundColor
  return background ? { ...style, '--data-grid-row-background': String(background) } as CSSProperties : style
}

function CellEditor<TData extends object>({ columnId, state }: { columnId: string; state: BodyState<TData> }) {
  const { editing, config, gridId, i18n } = useGrid<TData>()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  return (
    <div className="cell-editor">
      <input
        ref={inputRef}
        className="cell-editor-input"
        type={config.getEditorType(columnId)}
        list={config.getEditorListId(gridId, columnId)}
        step={config.isNumericColumn(columnId) ? 'any' : undefined}
        value={state.editDraft}
        disabled={state.editValidationPending}
        onChange={(event) => editing.setDraft(event.target.value)}
        onBlur={() => void editing.commitEdit()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void editing.commitEdit('down')
          } else if (event.key === 'Tab') {
            event.preventDefault()
            void editing.commitEdit(event.shiftKey ? 'prev' : 'next')
          } else if (event.key === 'Escape') {
            event.preventDefault()
            editing.cancelEdit()
          }
        }}
      />
      {state.editValidationPending && <span className="cell-editor-error neutral">{i18n.validating}</span>}
      {!state.editValidationPending && state.editError && <span className="cell-editor-error">{state.editError}</span>}
    </div>
  )
}

/** Contenido de una celda de datos: renderizador propio o presentacion segun `display`. */
function CellContent<TData extends object>({ row, columnId, state }: { row: Row<TData>; columnId: string; state: BodyState<TData> }) {
  const grid = useGrid<TData>()
  const { fmt } = grid
  const value = grid.getRenderedCellValue(row, columnId, state.pendingEdits)
  const formattedValue = fmt.formatCellValue(columnId, value, row.original)
  const renderer = grid.props.cells?.[columnId]

  if (renderer) {
    return renderer({
      value,
      formattedValue,
      row: row.original,
      rowModel: row,
      column: grid.config.get(columnId),
      columnId,
      updateValue: grid.editing.getCellValueUpdater(row.id, columnId),
    })
  }

  const tone = () => fmt.getCellTone(columnId, value, row.original)
  switch (fmt.getColumnDisplay(columnId)) {
    case 'avatar':
      return (
        <div className="avatar-cell">
          <span className="cell-avatar">{fmt.getAvatarText(columnId, value, row.original)}</span>
          <span>{formattedValue}</span>
        </div>
      )
    case 'tag':
      return <Badge variant={BADGE_VARIANT[tone()]}>{formattedValue}</Badge>
    case 'pill':
      return <span className={cn('value-pill', tone())}>{formattedValue}</span>
    case 'meter':
      return (
        <span className="meter-cell">
          <span className="meter-bar"><span style={{ width: fmt.getMeterWidth(columnId, value) }} /></span>
          <span>{formattedValue}</span>
        </span>
      )
    default:
      return formattedValue
  }
}

function DataCell<TData extends object>({ cell, index, row, rowIndex, isRowSelected, state }: {
  cell: Cell<TData, unknown>
  index: number
  row: Row<TData>
  rowIndex: number
  isRowSelected: boolean
  state: BodyState<TData>
}) {
  const grid = useGrid<TData>()
  const { i18n, selection, editing } = grid
  const columnId = cell.column.id
  const isSelect = columnId === SELECT_COLUMN_ID
  const key = cellKey(row.id, columnId)
  const cellMode = grid.options.selectionMode === 'cell'
  const isCellSelected = cellMode && state.selectedCells.has(key)
  const isEditing = isSameCell(state.editingCell, row.id, columnId)
  const isDirty = state.pendingEdits.has(key)
  const isReadonly = !isSelect && grid.isReadonlyCell(row, columnId)

  let content: ReactNode
  if (isSelect) {
    content = (
      <button
        className={cn('row-selector', { active: isRowSelected })}
        type="button"
        title={`${i18n.selectRow} ${row.id}`}
        aria-label={`${i18n.selectRow} ${row.id}`}
        aria-pressed={isRowSelected}
        onPointerDown={(event) => {
          event.stopPropagation()
          selection.rowPointerDown(event, row)
        }}
        onPointerEnter={() => selection.rowPointerEnter(row)}
      >
        <SelectorCheckbox checked={isRowSelected} />
      </button>
    )
  } else if (state.showSkeleton) {
    content = <span className="cell-skeleton" style={{ width: grid.fmt.getSkeletonWidth(columnId, rowIndex) }} />
  } else if (isEditing) {
    content = <CellEditor columnId={columnId} state={state} />
  } else if (cell.getIsGrouped()) {
    content = (
      <button className="group-cell" type="button" onClick={row.getToggleExpandedHandler()}>
        {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
        <span>{grid.fmt.getGroupedCellLabel(row, columnId)}</span>
        <span className="row-count">{grid.fmt.formatNumber(row.subRows.length)} {i18n.rows}</span>
      </button>
    )
  } else if (cell.getIsAggregated()) {
    content = <span className="aggregated-value">{grid.fmt.getAggregatedValue(columnId, cell.getValue())}</span>
  } else if (!cell.getIsPlaceholder()) {
    content = <CellContent row={row} columnId={columnId} state={state} />
  }

  return (
    <td
      data-row-id={row.id}
      data-column-id={columnId}
      aria-colindex={index + 1}
      aria-readonly={isReadonly}
      aria-selected={isRowSelected || isCellSelected || undefined}
      role={isSelect ? 'rowheader' : 'gridcell'}
      style={pinnedStyle(cell.column, 1)}
      className={cn(
        {
          'select-column': isSelect,
          'numeric-cell': grid.config.isNumericColumn(columnId),
          'placeholder-cell': cell.getIsPlaceholder(),
          'cell-selected': isCellSelected,
          'cell-active': cellMode && isSameCell(state.focusCell, row.id, columnId),
          'cell-editing': isEditing,
          'cell-dirty': isDirty,
          'cell-readonly': isReadonly,
        },
        cellMode && state.edges.get(key),
      )}
      onPointerDown={(event) => selection.cellPointerDown(event, row, columnId)}
      onPointerEnter={() => selection.cellPointerEnter(row, columnId)}
      onDoubleClick={() => editing.startCellEdit(row, columnId)}
    >
      {content}
      {!isSelect && isDirty && !isEditing && (
        <button
          className="cell-undo-button"
          type="button"
          title={i18n.undoCellEdit}
          aria-label={i18n.undoCellEdit}
          onPointerDown={(event) => {
            event.stopPropagation()
            event.preventDefault()
          }}
          onClick={(event) => {
            event.stopPropagation()
            editing.revertCellEdit(row.id, columnId)
          }}
        >
          <Undo2 />
        </button>
      )}
    </td>
  )
}

function GroupRow<TData extends object>({ row, rowIndex, ariaRowIndex }: { row: Row<TData>; rowIndex: number; ariaRowIndex: number }) {
  const grid = useGrid<TData>()
  const columnId = row.groupingColumnId ?? row.getAllCells().find((cell) => cell.getIsGrouped())?.column.id ?? ''
  const label = columnId ? grid.fmt.getGroupedCellLabel(row, columnId) : row.id
  const leafCount = row.getLeafRows().length || row.subRows.length

  return (
    <tr data-index={rowIndex} aria-rowindex={ariaRowIndex} role="row" className="group-row" style={getRowStyle(grid, row)}>
      <td className="group-row-cell" colSpan={grid.table.getVisibleLeafColumns().length} role="gridcell">
        <button
          className="group-row-toggle"
          type="button"
          aria-expanded={row.getIsExpanded()}
          style={{ paddingLeft: row.depth * 14 }}
          onClick={row.getToggleExpandedHandler()}
        >
          {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
          <span className="group-row-label">{label}</span>
          <span className="row-count">{grid.fmt.formatNumber(leafCount)} {grid.i18n.rows}</span>
        </button>
      </td>
    </tr>
  )
}

function DataRow<TData extends object>({ row, rowIndex, ariaRowIndex, state }: {
  row: Row<TData>
  rowIndex: number
  ariaRowIndex: number
  state: BodyState<TData>
}) {
  const grid = useGrid<TData>()
  const isRowSelected = grid.options.selectionMode !== 'none' && state.selectedRows.has(row.id)
  const rowNumber = grid.view.rowNumberById.get(row.id)
  const rowClass = typeof grid.props.rowClass === 'function' ? grid.props.rowClass(row.original) : grid.props.rowClass

  return (
    <tr
      data-index={rowIndex}
      aria-rowindex={ariaRowIndex}
      aria-selected={isRowSelected || undefined}
      role="row"
      className={cn({ selected: isRowSelected, 'row-striped': rowNumber != null && rowNumber % 2 === 0 }, rowClass)}
      style={getRowStyle(grid, row)}
    >
      {row.getVisibleCells().map((cell, index) => (
        <DataCell
          key={cell.id}
          cell={cell}
          index={index}
          row={row}
          rowIndex={rowIndex}
          isRowSelected={isRowSelected}
          state={state}
        />
      ))}
    </tr>
  )
}

/** Cuerpo virtualizado: solo se montan las filas visibles mas un margen (`overscan`). */
export function DataGridBody<TData extends object>() {
  const grid = useGrid<TData>()
  const { view, virtualizer, i18n } = grid
  const columnCount = grid.table.getVisibleLeafColumns().length
  const state = useGridState<TData, Omit<BodyState<TData>, 'edges' | 'showSkeleton'> & { hydrating: boolean; pageOffset: number }>((s) => ({
    selectedRows: s.selectedRows,
    selectedCells: s.selectedCells,
    focusCell: s.focusCell,
    editingCell: s.editingCell,
    editDraft: s.editDraft,
    editError: s.editError,
    editValidationPending: s.editValidationPending,
    pendingEdits: s.pendingEdits,
    hydrating: s.hydrating,
    pageOffset: grid.options.isPaginated ? s.pagination.pageIndex * s.pagination.pageSize : 0,
  }))
  const edges = useMemo(
    () => grid.options.selectionMode === 'cell'
      ? getSelectionEdges(state.selectedCells, view.visibleRowIds, view.visibleRowIdIndex, view.visibleDataColumnIds)
      : new Map<string, string>(),
    [grid.options.selectionMode, state.selectedCells, view]
  )
  const isLoading = Boolean(grid.props.loading) || state.hydrating
  const bodyState: BodyState<TData> = {
    ...state,
    edges,
    showSkeleton: !isLoading && virtualizer.isScrolling && view.visibleRows.length > 1000 && !state.editingCell,
  }

  const items = virtualizer.getVirtualItems()
  const paddingTop = items[0]?.start ?? 0
  const paddingBottom = items.length ? Math.max(0, virtualizer.getTotalSize() - items[items.length - 1].end) : 0
  const spacer = (height: number) => (
    <tr className="virtual-spacer" aria-hidden="true">
      <td colSpan={columnCount} style={{ height }} />
    </tr>
  )

  return (
    <tbody role="rowgroup">
      {paddingTop > 0 && spacer(paddingTop)}
      {items.map((item) => {
        const row = view.visibleRows[item.index]
        if (!row) return null
        const ariaRowIndex = state.pageOffset + item.index + 1
        return row.getIsGrouped()
          ? <GroupRow key={row.id} row={row} rowIndex={item.index} ariaRowIndex={ariaRowIndex} />
          : <DataRow key={row.id} row={row} rowIndex={item.index} ariaRowIndex={ariaRowIndex} state={bodyState} />
      })}
      {paddingBottom > 0 && spacer(paddingBottom)}
      {view.visibleRows.length === 0 && (
        <tr role="row">
          <td colSpan={columnCount} className="empty-state" role="gridcell">
            {grid.props.emptyText ?? i18n.emptyText}
          </td>
        </tr>
      )}
    </tbody>
  )
}
