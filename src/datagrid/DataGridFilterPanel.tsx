import { Fragment, useMemo, useRef } from 'react'
import type { Column } from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Plus, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { PopoverContent } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useGrid, useGridState } from './controller/runtime'
import type { DataGridFilterJoin } from './filters'
import type { DataGridFilterOperator } from './types'

const FACET_ROW_HEIGHT = { dense: 30, normal: 32, large: 36 } as const

function FacetList<TData extends object>({ column, search }: { column: Column<TData, unknown>; search: string }) {
  const grid = useGrid<TData>()
  const { filters, i18n, fmt } = grid
  const listRef = useRef<HTMLDivElement>(null)
  const facetedValues = column.getFacetedUniqueValues()
  const allOptions = useMemo(
    () => filters.buildFacetOptions(column),
    // Las opciones solo cambian cuando TanStack recalcula los valores unicos de la columna.
    [facetedValues, grid.fmt]
  )
  const options = filters.getVisibleFacetOptions(allOptions, column.id, search)
  const selected = filters.getValue(column.id).values
  const allVisibleSelected = options.length > 0 && options.every((option) => selected.includes(option.value))

  const virtualizer = useVirtualizer({
    count: options.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => FACET_ROW_HEIGHT[grid.options.density],
    overscan: 8,
  })

  return (
    <>
      <label className="check-row check-row-strong">
        <Checkbox checked={allVisibleSelected} onCheckedChange={() => filters.toggleAllFacetValues(column, options)} />
        <span>{i18n.selectAllValues}</span>
      </label>

      <div ref={listRef} className="facet-list">
        <div className="facet-list-spacer" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const option = options[item.index]
            return (
              <label
                key={option.value}
                className="check-row facet-row"
                style={{ height: item.size, transform: `translateY(${item.start}px)` }}
              >
                <Checkbox
                  checked={selected.includes(option.value)}
                  onCheckedChange={() => filters.toggleFacetValue(column, option.value)}
                />
                <span>{option.label}</span>
                <span className="facet-count">{fmt.formatNumber(option.count)}</span>
              </label>
            )
          })}
        </div>
      </div>
    </>
  )
}

function OperatorFilter<TData extends object>({ column }: { column: Column<TData, unknown> }) {
  const { filters, config, i18n, options } = useGrid<TData>()
  const value = filters.getValue(column.id)
  const conditions = filters.getConditions(column.id)
  const isDate = config.isDateFilterColumn(column.id)
  const isNumeric = config.isNumericFilterColumn(column.id)
  const operators = filters.getOperators(column.id)
  const join: DataGridFilterJoin = value.join ?? 'and'
  const removable = conditions.length > 1

  return (
    <div className="operator-filter-section">
      {conditions.map((condition, index) => {
        const operator = condition.operator ?? value.operator
        const isBetween = operator === 'between'
        return (
          <Fragment key={index}>
            <div className={cn('operator-filter', removable && 'removable')}>
              <Select
                items={operators}
                value={operator}
                onValueChange={(next) => filters.setOperator(column, next as DataGridFilterOperator, index)}
              >
                <SelectTrigger className="operator-select" aria-label={i18n.filterColumn}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={cn('data-grid-popup', `data-grid-${options.density}`)}>
                  {operators.map((item) => (
                    <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {isBetween ? <span /> : isDate ? (
                <input
                  type="date"
                  className="date-input"
                  value={condition.query ?? ''}
                  placeholder={filters.getQueryPlaceholder(column.id)}
                  onChange={(event) => filters.setQuery(column, event.target.value, index)}
                />
              ) : (
                <Input
                  value={condition.query ?? ''}
                  placeholder={filters.getQueryPlaceholder(column.id)}
                  onChange={(event) => filters.setQuery(column, event.target.value, index)}
                />
              )}

              {removable && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="remove-condition"
                  aria-label={i18n.filterRemoveCondition}
                  title={i18n.filterRemoveCondition}
                  onClick={() => filters.removeCondition(column, index)}
                >
                  <X />
                </Button>
              )}
            </div>

            {isBetween && (isDate || isNumeric) && (
              <div className="number-filter">
                {(['min', 'max'] as const).map((field) => (
                  <label key={field}>
                    <span>{field === 'min' ? i18n.filterMin : i18n.filterMax}</span>
                    {isDate ? (
                      <input
                        type="date"
                        className="date-input"
                        value={String(condition[field] ?? '')}
                        onChange={(event) => filters.setDateBoundary(column, field, event.target.value, index)}
                      />
                    ) : (
                      <Input
                        inputMode="decimal"
                        value={String(condition[field] ?? '')}
                        onChange={(event) => filters.setNumericBoundary(column, field, event.target.value, index)}
                      />
                    )}
                  </label>
                ))}
              </div>
            )}
          </Fragment>
        )
      })}

      <div className="condition-actions">
        {/* Una sola forma de combinar las condiciones de la columna: todas con Y o todas con O. */}
        {removable && (
          <div className="filter-join" role="radiogroup" aria-label={`${i18n.filterAnd} / ${i18n.filterOr}`}>
            {(['and', 'or'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={join === option}
                className={cn(join === option && 'active')}
                onClick={() => filters.setJoin(column, option)}
              >
                {option === 'and' ? i18n.filterAnd : i18n.filterOr}
              </button>
            ))}
          </div>
        )}
        <Button variant="ghost" size="xs" className="add-condition" onClick={() => filters.addCondition(column)}>
          <Plus />
          {i18n.filterAddCondition}
        </Button>
      </div>
    </div>
  )
}

/** Panel de filtro estilo Excel: operador + valor y lista de valores unicos virtualizada. */
export function DataGridFilterPanel<TData extends object>({ column }: { column: Column<TData, unknown> }) {
  const grid = useGrid<TData>()
  const { filters, config, i18n, options } = grid
  const search = useGridState<TData, string>((s) => s.optionSearch[column.id] ?? '')
  const label = config.labels[column.id] ?? column.id

  return (
    <PopoverContent
      id={`${grid.gridId}-${column.id}-filter-panel`}
      aria-label={`${i18n.filterForColumn} ${label}`}
      className={cn('data-grid-popup filter-panel', `data-grid-${options.density}`)}
      align="end"
      collisionPadding={12}
    >
      <div className="filter-sections">
        {filters.shouldShowOperatorFilter(column.id) && <OperatorFilter column={column} />}

        {config.shouldShowFacetValues(column.id) && (
          <div className="facet-filter-section">
            <Input
              className="option-search"
              icon={<Search />}
              value={search}
              placeholder={i18n.searchValues}
              onChange={(event) => filters.setOptionSearch(column.id, event.target.value)}
            />
            <FacetList column={column} search={search} />
          </div>
        )}
      </div>

      <div className="panel-actions">
        <Button variant="ghost" size="xs" onClick={() => filters.clear(column)}>{i18n.clear}</Button>
        <Button size="xs" onClick={filters.closeMenu}>{i18n.done}</Button>
      </div>
    </PopoverContent>
  )
}
