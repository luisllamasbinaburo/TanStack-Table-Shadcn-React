import type { Row } from '@tanstack/react-table'
import type { DataGridCellEdit, DataGridColumn } from '../types'
import { cloneRows, getColumnRawValue, setColumnRawValue } from '../utils/rows'
import { cellKey } from '../utils/selection'
import type { GridRuntime } from './runtime'

type MoveAfterCommit = 'next' | 'prev' | 'down'

const errorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback

/** Edicion inline con buffer de cambios pendientes o volcado inmediato (port de `useDataGridEditing`). */
export function createEditingActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store, config } = grid

  const resolveFlag = (
    flag: DataGridColumn<TData>['editable'],
    column: DataGridColumn<TData>,
    row: TData,
    value: unknown
  ) => typeof flag === 'function' ? flag({ column, row, value }) : flag

  function canEditCell(row: Row<TData>, columnId: string) {
    const column = config.get(columnId)
    if (!column) return false
    return Boolean(resolveFlag(column.editable, column, row.original, row.getValue(columnId)))
      && config.editableIds.has(columnId)
      && !grid.isReadonlyCell(row, columnId)
      && !row.getIsGrouped()
      && !store.getState().grouping.includes(columnId)
  }

  function startCellEdit(row: Row<TData>, columnId: string) {
    if (!canEditCell(row, columnId)) return
    const value = grid.getRenderedCellValue(row, columnId)
    const position = { rowId: row.id, columnId }

    store.setState({
      editingCell: position,
      editDraft: value == null ? '' : String(value),
      editError: '',
      selectedRows: new Set(),
      selectedCells: new Set([cellKey(row.id, columnId)]),
      anchorCell: position,
      focusCell: position,
    })
  }

  function cancelEdit() {
    store.setState({ editingCell: null, editDraft: '', editError: '', editValidationPending: false })
    grid.focusGrid()
  }

  function parseEditValue(column: DataGridColumn<TData>, rawValue: string, row: TData, rowId: string, previousValue: unknown) {
    if (column.parseEditValue) return column.parseEditValue({ column, rawValue, row, rowId, previousValue })

    const value = String(rawValue ?? '').trim()
    const options = config.editorOptionSets[column.id] ?? []
    if (column.strictOptions && options.length && !options.includes(value)) throw new Error('Valor no permitido')

    if (column.type === 'currency' || column.type === 'number') {
      const parsed = Number(value.replace(',', '.'))
      if (!Number.isFinite(parsed)) throw new Error('Número inválido')
      return parsed
    }

    if (column.type === 'date' || column.editor === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(value).getTime())) {
        throw new Error('Fecha YYYY-MM-DD')
      }
    }
    return value
  }

  async function validate(column: DataGridColumn<TData>, row: TData, rowId: string, value: unknown, previousValue: unknown) {
    const context = { column, row, rowId, value, previousValue }
    const columnResult = await column.validateEditValue?.(context)
    if (typeof columnResult === 'string' && columnResult.trim()) throw new Error(columnResult)
    const gridResult = await grid.props.validateEdit?.(context)
    if (typeof gridResult === 'string' && gridResult.trim()) throw new Error(gridResult)
  }

  /** Valor original (dato fuente) de la celda, aunque ya tenga cambios pendientes. */
  function getOriginalValue(rowId: string, column: DataGridColumn<TData>, fallback: unknown) {
    const pending = store.getState().pendingEdits.get(cellKey(rowId, column.id))
    if (pending) return pending.previousValue
    const index = grid.view.sourceRowIdIndex.get(rowId) ?? -1
    return index < 0 ? fallback : getColumnRawValue(grid.props.data[index], column)
  }

  function getLocalRow(rowId: string) {
    const index = grid.view.localRowIdIndex.get(rowId) ?? -1
    return { index, row: index < 0 ? undefined : store.getState().data[index] }
  }

  async function updateCellValue(rowId: string, columnId: string, nextValue: unknown, shouldValidate = true) {
    const { index, row } = getLocalRow(rowId)
    if (!row) throw new Error('Fila no encontrada')
    const column = config.get(columnId)
    if (!column) throw new Error('Columna no encontrada')

    const previousValue = getOriginalValue(rowId, column, getColumnRawValue(row, column))
    if (shouldValidate) await validate(column, row, rowId, nextValue, previousValue)

    const nextRow = setColumnRawValue(row, column, nextValue)
    const key = cellKey(rowId, columnId)
    const pending = grid.options.editMode === 'buffered'
    const pendingEdits = new Map(store.getState().pendingEdits)

    if (pending && !Object.is(nextValue, previousValue)) {
      pendingEdits.set(key, { key, rowId, columnId, value: nextValue, previousValue, row, nextRow, pending })
      store.setState({ pendingEdits })
    } else if (pending) {
      pendingEdits.delete(key)
      store.setState({ pendingEdits })
    } else {
      const data = store.getState().data.slice()
      data[index] = nextRow
      pendingEdits.delete(key)
      store.setState({ data, pendingEdits })
      emitData(cloneRows(data))
    }

    const payload: DataGridCellEdit<TData> = { rowId, columnId, value: nextValue, previousValue, row, nextRow, pending }
    grid.props.onCellEdit?.(payload)
    return payload
  }

  async function commitEdit(moveAfterCommit?: MoveAfterCommit) {
    const { editingCell, editDraft, editValidationPending } = store.getState()
    if (!editingCell || editValidationPending) return

    const column = config.get(editingCell.columnId)
    const { row } = getLocalRow(editingCell.rowId)
    if (!column || !row) {
      cancelEdit()
      return
    }

    try {
      const previousValue = getOriginalValue(editingCell.rowId, column, getColumnRawValue(row, column))
      const nextValue = parseEditValue(column, editDraft, row, editingCell.rowId, previousValue)
      store.setState({ editValidationPending: true })
      await updateCellValue(editingCell.rowId, editingCell.columnId, nextValue)
      store.setState({ editingCell: null, editDraft: '', editError: '', editValidationPending: false })
      grid.focusGrid()
      if (moveAfterCommit === 'next') grid.keyboard.moveFromCell(editingCell, 0, 1, false)
      if (moveAfterCommit === 'prev') grid.keyboard.moveFromCell(editingCell, 0, -1, false)
      if (moveAfterCommit === 'down') grid.keyboard.moveFromCell(editingCell, 1, 0, false)
    } catch (error) {
      store.setState({ editValidationPending: false, editError: errorMessage(error, 'Valor inválido') })
    }
  }

  function buildRowsWithPendingEdits() {
    const rows = cloneRows(grid.props.data)
    for (const change of store.getState().pendingEdits.values()) {
      const column = config.get(change.columnId)
      const index = grid.view.sourceRowIdIndex.get(change.rowId)
      if (!column || index == null || index < 0 || index >= rows.length) continue
      rows[index] = setColumnRawValue(rows[index], column, change.value)
    }
    return rows
  }

  /** Notifica los datos al padre recordando la referencia enviada (ver `emittedData`). */
  function emitData(rows: TData[]) {
    grid.transient.emittedData = rows
    grid.props.onDataChange?.(rows)
  }

  async function savePendingChanges() {
    const { pendingEdits, isSavingEdits } = store.getState()
    if (!pendingEdits.size || isSavingEdits) return
    store.setState({ isSavingEdits: true, saveError: '' })

    try {
      const rows = buildRowsWithPendingEdits()
      const changes = Array.from(pendingEdits.values())
      await grid.props.saveChanges?.({ rows, changes })
      emitData(rows)
      store.setState({ data: cloneRows(rows), pendingEdits: new Map(), saveError: '' })
      grid.props.onEditSave?.({ rows, changes })
    } catch (error) {
      store.setState({ saveError: errorMessage(error, 'No se pudieron guardar los cambios') })
    } finally {
      store.setState({ isSavingEdits: false })
    }
  }

  function revertPendingChanges() {
    if (!store.getState().pendingEdits.size) return
    store.setState({ data: cloneRows(grid.props.data), pendingEdits: new Map(), saveError: '' })
    cancelEdit()
    grid.props.onEditRevert?.()
  }

  function revertCellEdit(rowId: string, columnId: string) {
    const { pendingEdits, editingCell } = store.getState()
    const key = cellKey(rowId, columnId)
    if (!pendingEdits.has(key)) return

    const next = new Map(pendingEdits)
    next.delete(key)
    store.setState({ pendingEdits: next, saveError: '' })
    if (editingCell?.rowId === rowId && editingCell.columnId === columnId) cancelEdit()
  }

  return {
    canEditCell,
    startCellEdit,
    cancelEdit,
    commitEdit,
    updateCellValue,
    savePendingChanges,
    revertPendingChanges,
    revertCellEdit,
    setDraft: (editDraft: string) => store.setState({ editDraft }),
    getCellValueUpdater: (rowId: string, columnId: string) => (nextValue: unknown) => {
      updateCellValue(rowId, columnId, nextValue).catch((error) => {
        store.setState({ saveError: errorMessage(error, 'Valor inválido') })
      })
    },
  }
}
