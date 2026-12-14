import type { ReactNode } from 'react'
import { ArrowLeftRight, Copy, EllipsisVertical, FileSpreadsheet, Search, SlidersHorizontal, Table, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useGrid, useGridState } from './controller/runtime'
import { SELECT_COLUMN_ID } from './utils/columnDefs'

function ClearFilterIcon() {
  return (
    <svg className="clear-filter-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M10.83 8H21V6H8.83zm5 5H18v-2h-4.17zM14 16.83V18h-4v-2h3.17l-3-3H6v-2h2.17l-3-3H3V6h.17L1.39 4.22L2.8 2.81l18.38 18.38l-1.41 1.41z" />
    </svg>
  )
}

/** Casillas de visibilidad de columnas (menu "Columnas" o submenu en modo compacto). */
function ColumnVisibilityItems() {
  const { table, config, i18n } = useGrid()
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{i18n.visibleColumns}</DropdownMenuLabel>
      <div className="column-menu-list">
        {table.getAllLeafColumns().filter((column) => column.id !== SELECT_COLUMN_ID).map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={column.getIsVisible()}
            disabled={!column.getCanHide()}
            onCheckedChange={(visible) => column.toggleVisibility(visible)}
          >
            <span>{config.labels[column.id]}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </div>
    </DropdownMenuGroup>
  )
}

function MenuItem({ icon, children, disabled, onSelect }: {
  icon: ReactNode
  children: ReactNode
  disabled?: boolean
  onSelect: () => void
}) {
  return (
    <DropdownMenuItem disabled={disabled} onClick={onSelect}>
      {icon}<span>{children}</span>
    </DropdownMenuItem>
  )
}

export function DataGridToolbar() {
  const grid = useGrid()
  const { i18n, options, filters, commands, columns } = grid
  const mode = options.toolbarMode
  const popupClassName = cn('data-grid-popup', `data-grid-${options.density}`)
  const state = useGridState((s) => ({
    searchInput: s.globalFilterInput,
    searchPending: s.globalFilterInput !== s.globalFilter,
    grouping: s.grouping,
    hasSelection: s.selectedRows.size > 0 || s.selectedCells.size > 0,
    canReset: s.columnFilters.length > 0 || Boolean(s.globalFilter.trim())
      || s.selectedRows.size > 0 || s.selectedCells.size > 0 || s.grouping.length > 0,
  }))
  const searchPlaceholder = grid.props.globalSearchPlaceholder ?? i18n.searchPlaceholder

  return (
    <div className={cn('grid-toolbar', `mode-${mode}`)}>
      {mode === 'expanded' && (
        <div className="global-search">
          <Input
            icon={<Search />}
            value={state.searchInput}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            onChange={(event) => filters.updateGlobalFilter(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') filters.flushGlobalFilter() }}
            onBlur={filters.flushGlobalFilter}
          />
          {state.searchPending && <span className="search-pending">{i18n.searching}</span>}
        </div>
      )}

      {mode !== 'compact' && (
        <div
          className={cn('group-toolbar', { empty: !state.grouping.length })}
          aria-label={i18n.groupRows}
          onDragOver={(event) => event.preventDefault()}
          onDragEnter={(event) => event.preventDefault()}
          onDrop={columns.groupDrop}
        >
          <span className="toolbar-label">{i18n.groupBy}</span>
          {state.grouping.map((columnId) => (
            <button key={columnId} className="group-chip active" type="button" onClick={() => columns.removeGrouping(columnId)}>
              {columns.getGroupingLabel(columnId)}
              <X />
            </button>
          ))}
          <span className="drop-hint">{i18n.dragHeaderHere}</span>
        </div>
      )}

      <div className="toolbar-actions">
        {mode !== 'compact' && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger render={<Button className="toolbar-button" variant="secondary" size="xs" />}>
              <SlidersHorizontal />
              {i18n.columns}
            </DropdownMenuTrigger>
            <DropdownMenuContent className={cn(popupClassName, 'column-panel')} align="end" sideOffset={8}>
              <ColumnVisibilityItems />
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {mode !== 'compact' && (
          <Button className="toolbar-button" variant="ghost" size="xs" disabled={!state.canReset} onClick={commands.resetTable}>
            <ClearFilterIcon />
            {i18n.clear}
          </Button>
        )}

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger render={<Button className="options-button" variant="ghost" size="icon-xs" aria-label={i18n.options} />}>
            <EllipsisVertical />
          </DropdownMenuTrigger>
          <DropdownMenuContent className={cn(popupClassName, 'options-panel')} align="end" sideOffset={mode === 'compact' ? 4 : 8}>
            {mode === 'compact' && (
              <>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <SlidersHorizontal /><span>{i18n.columns}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className={cn(popupClassName, 'column-panel submenu-panel')} sideOffset={10}>
                    <ColumnVisibilityItems />
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <MenuItem icon={<ClearFilterIcon />} disabled={!state.canReset} onSelect={commands.resetTable}>
                  {i18n.clear}
                </MenuItem>
              </>
            )}
            <MenuItem icon={<Copy />} onSelect={() => void commands.copyAll()}>{i18n.copyAll}</MenuItem>
            <MenuItem icon={<Table />} onSelect={() => void commands.copyAll(true)}>{i18n.copyAllWithHeaders}</MenuItem>
            <MenuItem icon={<X />} disabled={!state.hasSelection} onSelect={grid.selection.clear}>{i18n.clearSelection}</MenuItem>
            <DropdownMenuSeparator />
            <MenuItem icon={<ArrowLeftRight />} onSelect={commands.resetColumns}>{i18n.resetColumns}</MenuItem>
            <MenuItem icon={<FileSpreadsheet />} onSelect={() => void commands.exportExcel()}>{i18n.exportToExcel}</MenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
