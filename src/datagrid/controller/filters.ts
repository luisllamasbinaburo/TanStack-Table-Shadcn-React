import type { Column } from '@tanstack/react-table'
import {
  dateFilterOperators,
  isFilterValueActive,
  normalizeFacetValue,
  numericFilterOperators,
  parseDateValue,
  textFilterOperators,
  type DataGridFacetOption,
  type DataGridFilterCondition,
  type DataGridFilterJoin,
  type DataGridFilterValue,
} from '../filters'
import type { DataGridFilterOperator } from '../types'
import type { GridRuntime } from './runtime'

/** Filtros por columna estilo Excel y busqueda global con debounce (port de `useDataGridFilters`). */
export function createFilterActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store, config, i18n, transient } = grid

  const operatorLabels: Record<DataGridFilterOperator, string> = {
    contains: i18n.filterContains,
    notContains: i18n.filterNotContains,
    startsWith: i18n.filterStartsWith,
    endsWith: i18n.filterEndsWith,
    equals: i18n.filterEquals,
    notEquals: i18n.filterNotEquals,
    between: i18n.filterBetween,
    gt: i18n.filterGreaterThan,
    gte: i18n.filterGreaterThanOrEqual,
    lt: i18n.filterLessThan,
    lte: i18n.filterLessThanOrEqual,
  }

  function getOperators(columnId: string) {
    const all = config.isDateFilterColumn(columnId)
      ? dateFilterOperators
      : config.isNumericFilterColumn(columnId) ? numericFilterOperators : textFilterOperators
    const allowed = config.getFilterOperators(columnId)
    return (allowed ? all.filter((operator) => allowed.includes(operator)) : all)
      .map((value) => ({ value, label: operatorLabels[value] }))
  }

  function getDefaultOperator(columnId: string): DataGridFilterOperator {
    const isScalar = config.isNumericFilterColumn(columnId) || config.isDateFilterColumn(columnId)
    const preferred: DataGridFilterOperator = isScalar ? 'equals' : 'contains'
    const operators = getOperators(columnId)
    return operators.some((operator) => operator.value === preferred) ? preferred : operators[0]?.value ?? preferred
  }

  function getValue(columnId: string): DataGridFilterValue {
    const value = grid.table.getColumn(columnId)?.getFilterValue() as DataGridFilterValue | undefined
    return {
      values: value?.values ?? [],
      operator: value?.operator ?? store.getState().selectedOperators[columnId] ?? getDefaultOperator(columnId),
      query: value?.query ?? '',
      min: value?.min ?? null,
      max: value?.max ?? null,
      join: value?.join ?? 'and',
      conditions: value?.conditions ?? [],
    }
  }

  function patch(column: Column<TData, unknown>, change: Partial<DataGridFilterValue>) {
    const next = { ...getValue(column.id), ...change }
    // Se conserva mientras haya condiciones extra, aunque esten vacias, para no perderlas en el panel.
    const keep = isFilterValueActive(next) || Boolean(next.conditions?.length)
    column.setFilterValue(keep ? next : undefined)
  }

  /** Condiciones en orden: index 0 = la de primer nivel, 1.. = `conditions`. */
  function getConditions(columnId: string): DataGridFilterCondition[] {
    const { operator, query, min, max, conditions = [] } = getValue(columnId)
    return [{ operator, query, min, max }, ...conditions]
  }

  function patchCondition(column: Column<TData, unknown>, index: number, change: DataGridFilterCondition) {
    if (index === 0) {
      patch(column, change)
      return
    }
    const conditions = (getValue(column.id).conditions ?? []).slice()
    conditions[index - 1] = { ...conditions[index - 1], ...change }
    patch(column, { conditions })
  }

  function clear(column: Column<TData, unknown>) {
    column.setFilterValue(undefined)
    store.setState((state) => {
      const { [column.id]: _removed, ...selectedOperators } = state.selectedOperators
      return { selectedOperators, optionSearch: { ...state.optionSearch, [column.id]: '' } }
    })
  }

  /** Valores distintos de la columna (con recuento), ordenados segun el tipo de filtro. */
  function buildFacetOptions(column: Column<TData, unknown>): DataGridFacetOption[] {
    if (!config.shouldShowFacetValues(column.id) || !config.isFilterable(column.id)) return []

    const options = new Map<string, DataGridFacetOption>()
    for (const [rawValue, count] of column.getFacetedUniqueValues()) {
      const value = normalizeFacetValue(rawValue)
      const existing = options.get(value)
      if (existing) existing.count += count
      else options.set(value, { label: grid.fmt.formatCellValue(column.id, rawValue), value, sortValue: rawValue, count })
    }

    return Array.from(options.values()).sort((a, b) => {
      if (config.isNumericFilterColumn(column.id)) return Number(a.sortValue) - Number(b.sortValue)
      if (config.isDateFilterColumn(column.id)) return (parseDateValue(a.sortValue) ?? 0) - (parseDateValue(b.sortValue) ?? 0)
      return a.label.localeCompare(b.label)
    })
  }

  /** Opciones visibles: filtradas por la busqueda del panel y limitadas a `optionLimit`. */
  function getVisibleFacetOptions(allOptions: DataGridFacetOption[], columnId: string, search: string) {
    const query = search.trim().toLowerCase()
    const matched = query ? allOptions.filter((option) => option.label.toLowerCase().includes(query)) : allOptions
    return matched.slice(0, config.getFacetOptionLimit(columnId))
  }

  function applyGlobalFilter(value: string) {
    grid.setControlled('globalFilter', value)
    if (grid.options.isPaginated) grid.commands.setPageIndex(0)
  }

  function cancelGlobalFilterTimer() {
    if (transient.globalFilterTimer) clearTimeout(transient.globalFilterTimer)
    transient.globalFilterTimer = null
  }

  return {
    getValue,
    getOperators,
    clear,
    buildFacetOptions,
    getVisibleFacetOptions,
    getConditions,
    hasFilter: (columnId: string) => store.getState().columnFilters
      .some((filter) => filter.id === columnId && isFilterValueActive(filter.value as DataGridFilterValue)),
    shouldShowOperatorFilter: (columnId: string) => config.getFilterType(columnId) !== 'set',
    getQueryPlaceholder: (columnId: string) => {
      const custom = config.getFilterPlaceholder(columnId)
      if (custom) return custom
      if (config.isDateFilterColumn(columnId)) return 'YYYY-MM-DD'
      return config.isNumericFilterColumn(columnId) ? i18n.filterValuePlaceholder : i18n.filterTextPlaceholder
    },

    toggleFacetValue(column: Column<TData, unknown>, value: string) {
      const { values } = getValue(column.id)
      patch(column, { values: values.includes(value) ? values.filter((item) => item !== value) : [...values, value] })
    },
    toggleAllFacetValues(column: Column<TData, unknown>, visibleOptions: DataGridFacetOption[]) {
      const { values } = getValue(column.id)
      const allSelected = visibleOptions.every((option) => values.includes(option.value))
      patch(column, { values: allSelected ? [] : visibleOptions.map((option) => option.value) })
    },
    setNumericBoundary(column: Column<TData, unknown>, field: 'min' | 'max', rawValue: string, index = 0) {
      patchCondition(column, index, { [field]: rawValue === '' ? null : Number(rawValue) })
    },
    setDateBoundary(column: Column<TData, unknown>, field: 'min' | 'max', rawValue: string, index = 0) {
      patchCondition(column, index, { [field]: rawValue || null })
    },
    setOperator(column: Column<TData, unknown>, operator: DataGridFilterOperator, index = 0) {
      if (index === 0) store.setState((state) => ({ selectedOperators: { ...state.selectedOperators, [column.id]: operator } }))
      patchCondition(column, index, operator === 'between' ? { operator } : { operator, min: null, max: null })
    },
    setQuery(column: Column<TData, unknown>, query: string, index = 0) {
      patchCondition(column, index, { query })
    },
    addCondition(column: Column<TData, unknown>) {
      const { conditions = [] } = getValue(column.id)
      patch(column, { conditions: [...conditions, { operator: getDefaultOperator(column.id), query: '' }] })
    },
    removeCondition(column: Column<TData, unknown>, index: number) {
      const [first, ...rest] = getConditions(column.id).filter((_, conditionIndex) => conditionIndex !== index)
      if (index === 0 && first?.operator) {
        const operator = first.operator
        store.setState((state) => ({ selectedOperators: { ...state.selectedOperators, [column.id]: operator } }))
      }
      patch(column, {
        operator: first?.operator,
        query: first?.query ?? '',
        min: first?.min ?? null,
        max: first?.max ?? null,
        conditions: rest,
      })
    },
    setJoin(column: Column<TData, unknown>, join: DataGridFilterJoin) {
      patch(column, { join })
    },
    setOptionSearch(columnId: string, value: string) {
      store.setState((state) => ({ optionSearch: { ...state.optionSearch, [columnId]: value } }))
    },

    toggleMenu(columnId: string) {
      store.setState((state) => ({ openFilterId: state.openFilterId === columnId ? null : columnId }))
    },
    closeMenu() {
      if (store.getState().openFilterId) store.setState({ openFilterId: null })
    },

    updateGlobalFilter(value: string) {
      store.setState({ globalFilterInput: value })
      cancelGlobalFilterTimer()
      transient.globalFilterTimer = setTimeout(() => {
        transient.globalFilterTimer = null
        applyGlobalFilter(value)
      }, grid.options.globalFilterDebounceMs)
    },
    flushGlobalFilter() {
      cancelGlobalFilterTimer()
      applyGlobalFilter(store.getState().globalFilterInput)
    },
    resetUiState() {
      cancelGlobalFilterTimer()
      store.setState({ globalFilterInput: '', optionSearch: {}, selectedOperators: {}, openFilterId: null })
    },
    cancelGlobalFilterTimer,
  }
}
