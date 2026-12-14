import type { MouseEvent, ReactElement } from 'react'
import {
  ArrowDownWideNarrow,
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUpNarrowWide,
  Check,
  ChevronsLeft,
  ChevronsRight,
  Circle,
  Copy,
  EyeOff,
  FileSpreadsheet,
  GitBranch,
  Pencil,
  Pin,
  Table,
  Undo2,
  X,
} from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { cn } from '@/lib/utils'
import { useGrid, useGridState } from './controller/runtime'
import { SELECT_COLUMN_ID } from './utils/columnDefs'
import { cellKey } from './utils/selection'

type PinValue = 'none' | 'left' | 'right'

function useMenuClassName(...extra: string[]) {
  const { options } = useGrid()
  return cn('data-grid-popup data-grid-context-menu', `data-grid-${options.density}`, ...extra)
}

/** Devuelve el foco al grid al cerrar, salvo que el menu haya abierto un editor de celda. */
function useFinalFocus() {
  const grid = useGrid()
  return () => {
    if (!grid.store.getState().editingCell) grid.focusGrid()
    return false
  }
}

/** Evento de Base UI: permite cancelar su manejador interno (abrir el menu). */
type BaseUIMouseEvent = MouseEvent & { preventBaseUIHandler: () => void }

/** Menu contextual de las celdas de datos (envuelve el contenedor con scroll). */
export function CellContextMenu({ children }: { children: ReactElement }) {
  const grid = useGrid()
  const { i18n, store, editing, commands } = grid
  const className = useMenuClassName()
  const finalFocus = useFinalFocus()
  const { target, hasSelection, pendingEdits } = useGridState((s) => ({
    target: s.contextTarget,
    hasSelection: s.selectedRows.size > 0 || s.selectedCells.size > 0,
    pendingEdits: s.pendingEdits,
  }))
  const row = target && target.columnId !== SELECT_COLUMN_ID
    ? grid.view.visibleDataRows.find((item) => item.id === target.rowId)
    : undefined
  const canEdit = Boolean(row && editing.canEditCell(row, target!.columnId))
  const hasPendingEdit = Boolean(row && pendingEdits.has(cellKey(target!.rowId, target!.columnId)))

  return (
    <ContextMenu onOpenChange={(open) => { if (!open) store.setState({ contextTarget: null }) }}>
      <ContextMenuTrigger
        render={children}
        onContextMenu={(event: BaseUIMouseEvent) => { if (!commands.openContextMenu(event)) event.preventBaseUIHandler() }}
      />
      <ContextMenuContent className={className} aria-label={i18n.contextMenu} finalFocus={finalFocus}>
        <ContextMenuItem disabled={!canEdit} onClick={() => row && editing.startCellEdit(row, target!.columnId)}>
          <Pencil /><span>{i18n.editCell}</span>
        </ContextMenuItem>
        <ContextMenuItem disabled={!hasSelection} onClick={() => commands.copySelection()}>
          <Copy /><span>{i18n.copySelection}</span>
        </ContextMenuItem>
        <ContextMenuItem disabled={!hasSelection} onClick={() => commands.copySelection(true)}>
          <Table /><span>{i18n.copySelectionWithHeaders}</span>
        </ContextMenuItem>
        <ContextMenuItem disabled={!hasPendingEdit} onClick={() => editing.revertCellEdit(target!.rowId, target!.columnId)}>
          <Undo2 /><span>{i18n.undoCellEdit}</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => void commands.exportExcel()}>
          <FileSpreadsheet /><span>{i18n.exportToExcel}</span>
        </ContextMenuItem>
        <ContextMenuItem disabled={!hasSelection} onClick={grid.selection.clear}>
          <X /><span>{i18n.clearSelection}</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** Menu contextual de cabecera: orden, fijado, autoajuste, visibilidad y agrupacion. */
export function HeaderContextMenu({ children }: { children: ReactElement }) {
  const grid = useGrid()
  const { i18n, store, table, config } = grid
  const className = useMenuClassName('data-grid-header-context-menu')
  const subClassName = useMenuClassName('context-menu-submenu')
  const finalFocus = useFinalFocus()
  const columnId = useGridState((s) => s.headerMenuColumnId)
  const column = columnId ? table.getColumn(columnId) : undefined
  const pin: PinValue = column?.getIsPinned() || 'none'

  function handleContextMenu(event: BaseUIMouseEvent) {
    const id = (event.target as HTMLElement).closest<HTMLElement>('th[data-column-id]')?.dataset.columnId
    const target = id ? table.getColumn(id) : undefined
    if (!target || target.id === SELECT_COLUMN_ID || target.columns.length) {
      event.preventDefault()
      event.preventBaseUIHandler()
      store.setState({ headerMenuColumnId: null })
      return
    }
    grid.filters.closeMenu()
    store.setState({ headerMenuColumnId: target.id })
  }

  const pinIcon = (value: PinValue, Icon: typeof Circle) => pin === value ? <Check /> : <Icon />

  return (
    <ContextMenu onOpenChange={(open) => { if (!open) store.setState({ headerMenuColumnId: null }) }}>
      <ContextMenuTrigger render={children} onContextMenu={handleContextMenu} />
      {column && (
        <ContextMenuContent
          className={className}
          aria-label={`${i18n.contextMenu}: ${config.labels[column.id] ?? column.id}`}
          finalFocus={finalFocus}
        >
          <ContextMenuItem disabled={!column.getCanSort()} onClick={() => column.toggleSorting(false)}>
            <ArrowUpNarrowWide /><span>{i18n.sortAscending}</span>
          </ContextMenuItem>
          <ContextMenuItem disabled={!column.getCanSort()} onClick={() => column.toggleSorting(true)}>
            <ArrowDownWideNarrow /><span>{i18n.sortDescending}</span>
          </ContextMenuItem>
          {column.getIsSorted() && (
            <ContextMenuItem onClick={() => column.clearSorting()}>
              <ArrowUpDown /><span>{i18n.clearSorting}</span>
            </ContextMenuItem>
          )}

          <ContextMenuSeparator />

          <ContextMenuSub>
            <ContextMenuSubTrigger className={cn({ active: pin !== 'none' })} disabled={!column.getCanPin()}>
              <Pin /><span>{i18n.pinColumn}</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className={subClassName} sideOffset={10} alignOffset={-7}>
              <ContextMenuRadioGroup
                value={pin}
                onValueChange={(value) => column.pin(value === 'none' ? false : value as 'left' | 'right')}
              >
                <ContextMenuRadioItem closeOnClick value="none" className={cn({ active: pin === 'none' })}>
                  {pinIcon('none', Circle)}<span>{i18n.noPinColumn}</span>
                </ContextMenuRadioItem>
                <ContextMenuRadioItem closeOnClick value="left" className={cn({ active: pin === 'left' })}>
                  {pinIcon('left', ChevronsLeft)}<span>{i18n.pinColumnLeft}</span>
                </ContextMenuRadioItem>
                <ContextMenuRadioItem closeOnClick value="right" className={cn({ active: pin === 'right' })}>
                  {pinIcon('right', ChevronsRight)}<span>{i18n.pinColumnRight}</span>
                </ContextMenuRadioItem>
              </ContextMenuRadioGroup>
            </ContextMenuSubContent>
          </ContextMenuSub>

          <ContextMenuSeparator />

          <ContextMenuItem onClick={() => grid.columns.autosize(column)}>
            <ArrowLeftRight /><span>{i18n.autosizeColumn}</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => grid.columns.autosize(column, true)}>
            <Table /><span>{i18n.autosizeAllColumns}</span>
          </ContextMenuItem>

          <ContextMenuSeparator />

          <ContextMenuItem disabled={!column.getCanHide()} onClick={() => column.toggleVisibility(false)}>
            <EyeOff /><span>{i18n.hideColumn}</span>
          </ContextMenuItem>
          <ContextMenuItem disabled={!column.getCanGroup()} onClick={() => grid.columns.toggleGrouping(column.id)}>
            <GitBranch /><span>{column.getIsGrouped() ? i18n.ungroupColumn : i18n.groupByColumn}</span>
          </ContextMenuItem>
        </ContextMenuContent>
      )}
    </ContextMenu>
  )
}
