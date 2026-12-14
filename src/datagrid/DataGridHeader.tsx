import type { CSSProperties } from 'react'
import type { Column, Header } from '@tanstack/react-table'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Pin } from 'lucide-react'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { DataGridFilterPanel } from './DataGridFilterPanel'
import { HeaderContextMenu } from './DataGridMenus'
import { useGrid, useGridState } from './controller/runtime'
import { SELECT_COLUMN_ID } from './utils/columnDefs'

export function pinnedStyle<TData>(column: Column<TData, unknown>, zIndex: number): CSSProperties | undefined {
  const pinned = column.getIsPinned()
  if (!pinned) return undefined
  return pinned === 'left'
    ? { position: 'sticky', left: column.getStart('left'), zIndex }
    : { position: 'sticky', right: column.getAfter('right'), zIndex }
}

function FilterIcon() {
  return (
    <svg className="filter-icon" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="currentColor" d="M2 4h14v2H2zm2 4h10v2H4zm3 4h4v2H7z" />
    </svg>
  )
}

export function SelectorCheckbox({ checked }: { checked: boolean }) {
  return (
    <span className={cn('selector-checkbox', { checked })}>
      {checked && <span className="check-icon" />}
    </span>
  )
}

function SelectAllButton() {
  const grid = useGrid()
  const rows = grid.view.visibleDataRows
  const checked = useGridState((s) => rows.length > 0 && rows.every((row) => s.selectedRows.has(row.id)))
  return (
    <button
      className="row-selector all"
      type="button"
      title={grid.i18n.selectVisibleRows}
      aria-label={grid.i18n.selectVisibleRows}
      onPointerDown={grid.selection.selectAllVisibleRows}
    >
      <SelectorCheckbox checked={checked} />
    </button>
  )
}

function HeaderCell<TData extends object>({ header, index }: { header: Header<TData, unknown>; index: number }) {
  const grid = useGrid<TData>()
  const { i18n, config, gridId } = grid
  const column = header.column
  const isGroup = header.subHeaders.length > 0
  const label = config.labels[column.id] ?? String(column.columnDef.header ?? '')
  const sorted = column.getIsSorted()
  const pinned = column.getIsPinned()
  const draggable = grid.columns.canDrag(column)
  const { openFilterId, dropTargetColumnId, dropPosition } = useGridState<TData, {
    openFilterId: string | null
    dropTargetColumnId: string | null
    dropPosition: 'left' | 'right' | null
  }>((s) => ({ openFilterId: s.openFilterId, dropTargetColumnId: s.dropTargetColumnId, dropPosition: s.dropPosition }))
  const isDropTarget = grid.options.enableColumnReorder && dropTargetColumnId === column.id
  const filterOpen = openFilterId === column.id

  return (
    <th
      colSpan={header.colSpan}
      aria-colindex={index + 1}
      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : column.getCanSort() ? 'none' : undefined}
      data-column-id={column.id}
      draggable={draggable}
      role="columnheader"
      scope="col"
      style={{ width: header.getSize(), ...pinnedStyle(column, 2) }}
      className={cn({
        'select-column': column.id === SELECT_COLUMN_ID,
        'group-header': isGroup,
        'numeric-header': config.isNumericFilterColumn(column.id),
        'draggable-header': draggable,
        'is-resizing': column.getIsResizing(),
        'drop-target-left': isDropTarget && dropPosition === 'left',
        'drop-target-right': isDropTarget && dropPosition === 'right',
      })}
      onDragStart={(event) => grid.columns.dragStart(event, column)}
      onDragEnter={(event) => grid.columns.dragOver(event, column)}
      onDragOver={(event) => grid.columns.dragOver(event, column)}
      onDragLeave={grid.columns.dragLeave}
      onDrop={(event) => grid.columns.drop(event, column)}
      onDragEnd={grid.columns.resetReorder}
    >
      {!header.isPlaceholder && column.id === SELECT_COLUMN_ID && <SelectAllButton />}

      {!header.isPlaceholder && column.id !== SELECT_COLUMN_ID && (
        <div className={cn('header-content', { centered: isGroup })}>
          {column.getCanSort() && !isGroup ? (
            <button
              className={cn('header-sort', { active: sorted })}
              type="button"
              aria-label={`${i18n.sortByColumn} ${label}`}
              onClick={column.getToggleSortingHandler()}
            >
              <span>{label}</span>
              {sorted === 'asc' && <ArrowUpNarrowWide />}
              {sorted === 'desc' && <ArrowDownWideNarrow />}
            </button>
          ) : (
            <span>{String(column.columnDef.header ?? '')}</span>
          )}

          {!isGroup && pinned && (
            <span
              className={cn('pinned-indicator', `pinned-${pinned}`)}
              title={pinned === 'left' ? i18n.pinColumnLeft : i18n.pinColumnRight}
              aria-hidden="true"
            >
              <Pin />
            </span>
          )}

          {column.getCanFilter() && !isGroup && (
            <Popover
              open={filterOpen}
              onOpenChange={(open) => open ? grid.store.setState({ openFilterId: column.id }) : grid.filters.closeMenu()}
            >
              <PopoverTrigger
                className={cn('icon-button filter-button', { active: grid.filters.hasFilter(column.id) || filterOpen })}
                aria-controls={`${gridId}-${column.id}-filter-panel`}
                aria-label={`${i18n.filterColumn} ${label}`}
              >
                <FilterIcon />
              </PopoverTrigger>
              {filterOpen && <DataGridFilterPanel column={column} />}
            </Popover>
          )}
        </div>
      )}

      {column.getCanResize() && (
        <button
          className="resize-handle"
          type="button"
          aria-label={i18n.resizeColumn}
          onMouseDown={(event) => {
            event.stopPropagation()
            event.preventDefault()
            header.getResizeHandler()(event)
          }}
          onTouchStart={(event) => {
            event.stopPropagation()
            header.getResizeHandler()(event)
          }}
          onDoubleClick={(event) => {
            event.stopPropagation()
            column.resetSize()
          }}
        />
      )}
    </th>
  )
}

export function DataGridHeader<TData extends object>() {
  const { table } = useGrid<TData>()
  return (
    <HeaderContextMenu>
      <thead role="rowgroup">
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id} role="row">
            {headerGroup.headers.map((header, index) => (
              <HeaderCell key={header.id} header={header} index={index} />
            ))}
          </tr>
        ))}
      </thead>
    </HeaderContextMenu>
  )
}
