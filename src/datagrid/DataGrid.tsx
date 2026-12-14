import { useStore } from 'zustand'
import { cn } from '@/lib/utils'
import { DataGridBody } from './DataGridBody'
import { DataGridFooter } from './DataGridFooter'
import { DataGridHeader } from './DataGridHeader'
import { CellContextMenu } from './DataGridMenus'
import { DataGridToolbar } from './DataGridToolbar'
import { GridContext } from './controller/runtime'
import { getDisplayColumns } from './utils/columnDefs'
import type { DataGridProps } from './types'
import { useDataGrid } from './useDataGrid'
import './DataGrid.css'

/**
 * Rejilla empresarial reutilizable: React + TanStack Table + TanStack Virtual + zustand + shadcn/ui.
 * Cada instancia tiene su propio store; los subcomponentes lo leen por contexto.
 */
export function DataGrid<TData extends object>(props: DataGridProps<TData>) {
  const grid = useDataGrid(props)
  const { table, options, i18n, view, config, gridId } = grid
  const hydrating = useStore(grid.store, (s) => s.hydrating)
  const isLoading = Boolean(props.loading) || hydrating
  const ariaLabel = props.ariaLabel ?? 'Rejilla de datos'
  const visibleColumns = getDisplayColumns(table)

  return (
    <GridContext.Provider value={grid}>
      <div
        ref={grid.rootRef}
        className={cn(
          'data-grid',
          `data-grid-${options.density}`,
          `data-grid-selection-${options.selectionMode}`,
          `data-grid-toolbar-${options.toolbarMode}`,
          {
            'data-grid-vertical-lines': props.verticalLines,
            'data-grid-striped-rows': props.stripedRows,
          },
          props.className,
        )}
        role="region"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-busy={isLoading || undefined}
        onCopy={grid.commands.handleCopy}
        onPaste={grid.commands.handlePaste}
        onKeyDown={grid.keyboard.handleKeyDown}
      >
        <DataGridToolbar />

        <CellContextMenu>
          <div ref={grid.shellRef} className="table-shell" onScroll={grid.filters.closeMenu}>
            <table
              role="grid"
              aria-label={ariaLabel}
              aria-rowcount={view.filteredCount}
              aria-colcount={visibleColumns.length}
              style={{ width: table.getTotalSize() }}
            >
              <colgroup>
                {visibleColumns.map((column) => <col key={column.id} style={{ width: column.getSize() }} />)}
              </colgroup>
              <DataGridHeader />
              <DataGridBody />
            </table>
          </div>
        </CellContextMenu>

        {Object.entries(config.editorOptionSets).map(([columnId, values]) => (
          <datalist key={columnId} id={config.getEditorListId(gridId, columnId)}>
            {values.map((value) => <option key={value} value={value} />)}
          </datalist>
        ))}

        <DataGridFooter className="grid-footer-gap" />

        {isLoading && (
          <div className="grid-loading-mask" role="status" aria-live="polite">
            <div className="grid-loading-card">
              <span className="loader-spinner" aria-hidden="true" />
              <span>{i18n.loadingText}</span>
            </div>
          </div>
        )}
      </div>
    </GridContext.Provider>
  )
}
