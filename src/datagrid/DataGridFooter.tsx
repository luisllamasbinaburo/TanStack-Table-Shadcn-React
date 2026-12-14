import { ChevronLeft, ChevronRight, ChevronsDown, ChevronsLeft, ChevronsRight, ChevronsUp, Save, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useGrid, useGridState } from './controller/runtime'

function Summary() {
  const grid = useGrid()
  const { i18n, fmt, view, options } = grid
  const s = useGridState((state) => ({
    selectedRows: state.selectedRows.size,
    selectedCells: state.selectedCells.size,
    pendingEdits: state.pendingEdits.size,
    saveError: state.saveError,
  }))
  const pageRows = options.isPaginated ? 0 : view.visibleDataRows.length
  const description = options.isPaginated
    ? `${i18n.page} ${fmt.formatNumber(view.currentPage)} ${i18n.of} ${fmt.formatNumber(view.pageCount)} · ${fmt.formatNumber(view.filteredCount)} ${i18n.filteredRows}`
    : `${fmt.formatNumber(pageRows)} ${i18n.rows} ${i18n.of} ${fmt.formatNumber(view.filteredCount)} ${i18n.filteredRows} · ${fmt.formatNumber(grid.virtualizer.getVirtualItems().length)} ${i18n.renderedRows}`

  return (
    <div className="pagination-info">
      {description}
      {s.selectedRows > 0 && (
        <div className="selection-stats">
          {i18n.selectedRows}: {s.selectedRows}
          {s.selectedCells > 0 && <span className="cell-stats"> ({i18n.selectedCells}: {s.selectedCells})</span>}
        </div>
      )}
      {s.pendingEdits > 0 && <span className="dirty-count">{fmt.formatNumber(s.pendingEdits)} {i18n.pendingChanges}</span>}
      {s.saveError && <span className="save-error">{s.saveError}</span>}
    </div>
  )
}

export function DataGridFooter({ className }: { className?: string }) {
  const grid = useGrid()
  const { i18n, options, view, commands, editing, props } = grid
  const summaryPosition = props.footerSummaryPosition ?? 'left'
  const { pagination, hasPendingEdits, isSaving } = useGridState((s) => ({
    pagination: s.pagination,
    hasPendingEdits: s.pendingEdits.size > 0,
    isSaving: s.isSavingEdits,
  }))
  const canPrevious = pagination.pageIndex > 0
  const canNext = pagination.pageIndex < view.pageCount - 1

  return (
    <div className={cn('grid-footer', className)}>
      <div className="footer-start">
        {props.footerStart}
        {summaryPosition === 'left' && <Summary />}
      </div>

      <div className="footer-controls">
        {summaryPosition === 'pagination' && <Summary />}

        {(props.showEditActions ?? true) && hasPendingEdits && (
          <>
            <Button variant="ghost" size="sm" disabled={isSaving} onClick={editing.revertPendingChanges}>
              <Undo2 />
              {i18n.cancelChanges}
            </Button>
            <Button size="sm" loading={isSaving} onClick={() => void editing.savePendingChanges()}>
              {!isSaving && <Save />}
              {i18n.saveChanges}
            </Button>
          </>
        )}

        {options.isPaginated ? (
          <>
            {props.showPageSizeSelector && (
              <Select value={String(pagination.pageSize)} onValueChange={(value) => commands.setPageSize(Number(value))}>
                <SelectTrigger className="page-size-select" aria-label={i18n.rowsPerPage}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={cn('data-grid-popup', `data-grid-${options.density}`)}>
                  {options.pageSizeOptions.map((size) => (
                    <SelectItem key={size} value={String(size)}>{size}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button variant="ghost" size="icon-xs" aria-label={i18n.firstPage} disabled={!canPrevious} onClick={() => commands.setPageIndex(0)}>
              <ChevronsLeft />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={i18n.previousPage} disabled={!canPrevious} onClick={() => commands.setPageIndex(pagination.pageIndex - 1)}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={i18n.nextPage} disabled={!canNext} onClick={() => commands.setPageIndex(pagination.pageIndex + 1)}>
              <ChevronRight />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={i18n.lastPage} disabled={!canNext} onClick={() => commands.setPageIndex(view.pageCount - 1)}>
              <ChevronsRight />
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="icon-xs" aria-label={i18n.goToStart} onClick={() => grid.virtualizer.scrollToIndex(0)}>
              <ChevronsUp />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={i18n.goToEnd}
              onClick={() => grid.virtualizer.scrollToIndex(Math.max(view.visibleRows.length - 1, 0))}
            >
              <ChevronsDown />
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
