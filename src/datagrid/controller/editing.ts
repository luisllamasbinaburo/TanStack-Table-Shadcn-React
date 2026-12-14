import type { Row } from '@tanstack/react-table'
import type { DataGridCellPosition, DataGridPendingEdit, DataGridColumn } from '../types'
import { createRowIdIndex, cloneRows, getColumnRawValue, setColumnRawValue } from '../utils/rows'
import { cellKey } from '../utils/selection'
import type { GridRuntime } from './runtime'

type MoveAfterCommit = 'next' | 'prev' | 'down'

const errorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback

/** Edicion inline con buffer de cambios pendientes o volcado inmediato (port de `useDataGridEditing`). */
export function createEditingActions<TData extends object>(grid: GridRuntime<TData>) {
  const { store, config, i18n, transient } = grid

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
    if (store.getState().editValidationPending || !canEditCell(row, columnId)) return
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
    if (column.strictOptions && options.length && !options.includes(value)) throw new Error(i18n.invalidOption)

    if (column.type === 'currency' || column.type === 'number') {
      if (!value) return null
      const parsed = Number(value.replace(',', '.'))
      if (!Number.isFinite(parsed)) throw new Error(i18n.invalidNumber)
      return parsed
    }

    if (column.type === 'date' || column.editor === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(value).getTime())) {
        throw new Error(i18n.invalidDate)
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

  type Change = DataGridPendingEdit<TData>
  type Input = DataGridCellPosition & { value: unknown }

  // Los controladores se recrean en cada render. El lote enviado vive en transient.
  function reconcile(data: TData[], edits = store.getState().pendingEdits) {
    const pendingEdits = new Map(edits)
    let saveError = ''
    if (!edits.size) return { data, pendingEdits, saveError }
    const indices = createRowIdIndex(data, grid.props.rowKey)
    for (const [key, change] of edits) {
      if (transient.savingKeys.has(key)) continue
      const row = data[indices.get(change.rowId) ?? -1]
      const column = config.get(change.columnId)
      if (!row || !column) {
        saveError = i18n.editConflict
        continue
      }
      const current = getColumnRawValue(row, column)
      if (Object.is(current, change.value)) pendingEdits.delete(key)
      else if (!Object.is(current, change.previousValue)) saveError = i18n.editConflict
      else pendingEdits.set(key, { ...change, row, nextRow: setColumnRawValue(row, column, change.value) })
    }
    return { data, pendingEdits, saveError }
  }

  // Valida el bloque completo antes de publicar un unico cambio de estado.
  async function applyValues(inputs: Input[], parse: boolean, shouldValidate = true) {
    const initial = store.getState()
    const pending = grid.options.editMode === 'buffered'
    const staged = new Map<number, TData>()
    const changes: Change[] = []
    for (const { rowId, columnId, value: raw } of inputs) {
      const index = grid.view.localRowIdIndex.get(rowId) ?? -1
      const row = staged.get(index) ?? initial.data[index]
      if (!row) throw new Error(i18n.missingRow)
      const column = config.get(columnId)
      if (!column) throw new Error(i18n.missingColumn)
      const key = cellKey(rowId, columnId)
      const previousValue = getColumnRawValue(row, column)
      const value = parse ? parseEditValue(column, String(raw), row, rowId, previousValue) : raw
      if (shouldValidate) await validate(column, row, rowId, value, previousValue)
      const nextRow = setColumnRawValue(row, column, value)
      staged.set(index, nextRow)
      changes.push({ key, rowId, columnId, value, previousValue, row, nextRow, pending })
    }

    const current = store.getState()
    if (initial.data !== current.data || initial.pendingEdits !== current.pendingEdits) {
      throw new Error(i18n.editConflict)
    }
    const pendingEdits = new Map(initial.pendingEdits)
    for (const change of changes) {
      if (pending && (transient.savingKeys.has(change.key) || !Object.is(change.value, change.previousValue))) {
        pendingEdits.set(change.key, change)
      } else pendingEdits.delete(change.key)
    }
    if (pending) store.setState({ pendingEdits, saveError: '' })
    else {
      const data = initial.data.slice()
      staged.forEach((row, index) => { data[index] = row })
      store.setState({ data, pendingEdits, saveError: '' })
      emitData(cloneRows(data))
    }
    for (const change of changes) grid.props.onCellEdit?.(change)
    return changes
  }

  async function updateCellValue(rowId: string, columnId: string, value: unknown, shouldValidate = true) {
    return (await applyValues([{ rowId, columnId, value }], false, shouldValidate))[0]
  }

  async function pasteCells(inputs: Input[]) {
    if (!inputs.length) return
    try {
      await applyValues(inputs, true)
    } catch (error) {
      store.setState({ saveError: errorMessage(error, i18n.invalidValue) })
    }
  }

  async function commitEdit(moveAfterCommit?: MoveAfterCommit) {
    const { editingCell, editDraft, editValidationPending } = store.getState()
    if (!editingCell || editValidationPending) return

    try {
      store.setState({ editValidationPending: true })
      await applyValues([{ ...editingCell, value: editDraft }], true)
      store.setState({ editingCell: null, editDraft: '', editError: '', editValidationPending: false })
      grid.focusGrid()
      if (moveAfterCommit === 'next') grid.keyboard.moveFromCell(editingCell, 0, 1, false)
      if (moveAfterCommit === 'prev') grid.keyboard.moveFromCell(editingCell, 0, -1, false)
      if (moveAfterCommit === 'down') grid.keyboard.moveFromCell(editingCell, 1, 0, false)
    } catch (error) {
      store.setState({ editValidationPending: false, editError: errorMessage(error, i18n.invalidValue) })
    }
  }

  /** Notifica los datos al padre recordando la referencia enviada (ver `emittedData`). */
  function emitData(rows: TData[]) {
    grid.transient.emittedData = rows
    grid.props.onDataChange?.(rows)
  }

  async function savePendingChanges() {
    const initial = store.getState()
    if (!initial.pendingEdits.size || initial.isSavingEdits) return
    const base = reconcile(initial.data)
    store.setState(base)
    if (base.saveError || !base.pendingEdits.size) return
    const changes = Array.from(base.pendingEdits.values())
    transient.savingKeys = new Set(base.pendingEdits.keys())
    store.setState({ isSavingEdits: true })

    try {
      const rows = cloneRows(base.data)
      const indices = createRowIdIndex(rows, grid.props.rowKey)
      for (const change of changes) {
        const index = indices.get(change.rowId)!
        rows[index] = setColumnRawValue(rows[index], config.get(change.columnId)!, change.value)
      }
      await grid.props.saveChanges?.({ rows, changes })

      // Respeta filas reordenadas, campos externos y ediciones posteriores al envio.
      transient.savingKeys.clear()
      const current = store.getState()
      const refreshed = current.data !== base.data
      const merged = refreshed ? cloneRows(current.data) : rows
      const latestIndices = refreshed ? createRowIdIndex(merged, grid.props.rowKey) : indices
      const remaining = new Map(current.pendingEdits)
      for (const change of changes) {
        if (refreshed) {
          const index = latestIndices.get(change.rowId)
          const column = config.get(change.columnId)
          if (index == null || !column) continue
          const value = getColumnRawValue(merged[index], column)
          if (!Object.is(value, change.previousValue) && !Object.is(value, change.value)) continue
          merged[index] = setColumnRawValue(merged[index], column, change.value)
        }
        const latest = remaining.get(change.key)
        if (!latest || Object.is(latest.value, change.value)) remaining.delete(change.key)
        else remaining.set(change.key, { ...latest, previousValue: change.value })
      }
      store.setState(reconcile(cloneRows(merged), remaining))
      emitData(merged)
      grid.props.onEditSave?.({ rows: merged, changes })
    } catch (error) {
      store.setState({ saveError: errorMessage(error, i18n.saveFailed) })
    } finally {
      transient.savingKeys.clear()
      store.setState({ isSavingEdits: false })
    }
  }

  function revertPendingChanges() {
    if (!store.getState().pendingEdits.size || store.getState().isSavingEdits) return
    store.setState({ pendingEdits: new Map(), saveError: '' })
    cancelEdit()
    grid.props.onEditRevert?.()
  }

  function revertCellEdit(rowId: string, columnId: string) {
    const { pendingEdits, editingCell } = store.getState()
    const key = cellKey(rowId, columnId)
    if (!pendingEdits.has(key) || transient.savingKeys.has(key)) return

    const next = new Map(pendingEdits)
    next.delete(key)
    store.setState({ pendingEdits: next, saveError: '' })
    if (editingCell?.rowId === rowId && editingCell.columnId === columnId) cancelEdit()
  }

  return {
    reconcile,
    pasteCells,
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
        store.setState({ saveError: errorMessage(error, i18n.invalidValue) })
      })
    },
  }
}
