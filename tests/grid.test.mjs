import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'

const dom = new JSDOM('<body></body>', { pretendToBeVisual: true })
const { window } = dom
Object.assign(globalThis, {
  window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true,
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
})
const { createRoot } = await import('react-dom/client')
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(async () => { await vite.close(); window.close() })
const load = name => vite.ssrLoadModule('/src/datagrid/' + name + '.ts')
const { useDataGrid } = await load('useDataGrid')
const { cellKey, parseCellKey } = await load('utils/selection')
const { parseClipboardText, buildCellsText } = await load('utils/clipboard')
const { createExcelFilter } = await load('filters')

function mount(t, overrides = {}) {
  const root = createRoot(document.createElement('div'))
  let grid
  let props = {
    data: [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 4 }],
    columns: ['x', 'y'].map(id => ({ id, header: id, type: 'number', editable: true })),
    selectionMode: 'cell', rowKey: 'id', ...overrides,
  }
  function Probe() { grid = useDataGrid(props); return null }
  function render(next) {
    props = { ...props, ...next }
    act(() => root.render(createElement(Probe)))
  }
  render()
  t.after(() => act(() => root.unmount()))
  const state = () => grid.store.getState()
  const edit = (value, column = 'x') => act(async () => {
    await grid.editing.updateCellValue('a', column, value)
  })
  const paste = text => act(async () => {
    grid.store.setState({ hydrating: false })
    const event = { target: document.body, button: 0, preventDefault() {}, clipboardData: { getData: () => text } }
    grid.selection.cellPointerDown(event, grid.view.visibleDataRows[0], 'x')
    await grid.commands.handlePaste(event)
  })
  return { get grid() { return grid }, render, state, edit, paste }
}

test('external refresh rebases by ID and blocks missing or conflicting rows', async t => {
  const g = mount(t)
  await g.edit(5)
  g.render({ data: [{ id: 'b' }, { id: 'a', x: 1, y: 9 }] })
  assert.equal(g.state().pendingEdits.get(cellKey('a', 'x')).nextRow.y, 9)
  for (const data of [[], [{ id: 'a', x: 7 }]]) {
    g.render({ data })
    await act(() => g.grid.editing.savePendingChanges())
    assert.equal(g.state().saveError, g.grid.i18n.editConflict)
    assert.equal(g.state().pendingEdits.size, 1)
  }
  g.render({ data: [{ id: 'a', x: 5 }] })
  assert.equal(g.state().pendingEdits.size, 0)
})

test('edits survive a save across renders and a concurrent refresh', async t => {
  let release
  const g = mount(t, { saveChanges: () => new Promise(resolve => { release = resolve }) })
  await g.edit(5)
  const save = g.grid.editing.savePendingChanges()
  g.render({ data: [{ id: 'b' }, { id: 'a', x: 1, y: 9 }] })
  await g.edit(1)
  await g.edit(7, 'y')
  await act(async () => { release(); await save })
  assert.deepEqual(g.state().data, [{ id: 'b' }, { id: 'a', x: 5, y: 9 }])
  assert.deepEqual([...g.state().pendingEdits.values()].map(c => [c.previousValue, c.value]), [[5, 1], [9, 7]])
})

test('failed save keeps pending changes and uses custom i18n', async t => {
  const g = mount(t, { saveChanges: () => Promise.reject(null), i18n: { saveFailed: 'Offline' } })
  await g.edit(6)
  await act(() => g.grid.editing.savePendingChanges())
  assert.equal(g.state().pendingEdits.size, 1)
  assert.equal(g.state().saveError, 'Offline')
})

test('clearing a number displays null and reopens blank', async t => {
  const g = mount(t)
  const row = g.grid.view.visibleDataRows[0]
  g.grid.editing.startCellEdit(row, 'x')
  g.grid.editing.setDraft('')
  await act(() => g.grid.editing.commitEdit())
  assert.equal(g.grid.getRenderedCellValue(row, 'x'), null)
  g.grid.editing.startCellEdit(row, 'x')
  assert.equal(g.state().editDraft, '')
})

test('paste validates the whole block before emitting one immediate update', async t => {
  const updates = []
  const g = mount(t, {
    editMode: 'immediate', onDataChange: rows => updates.push(rows),
    validateEdit: async ({ value }) => value < 0 ? 'negative' : undefined,
    i18n: { invalidNumber: 'Invalid' },
  })
  await g.paste('1\t2\n3\toops')
  assert.equal(g.state().saveError, 'Invalid')
  await g.paste('1\t2\n3\t-1')
  assert.equal(g.state().saveError, 'negative')
  assert.equal(updates.length, 0)
  await g.paste('3,5\t4\r\n5\t6\r\n')
  assert.deepEqual(updates, [[{ id: 'a', x: 3.5, y: 4 }, { id: 'b', x: 5, y: 6 }]])
})

test('paste preserves read-only positions and rejects overflow', async t => {
  const g = mount(t, { readonly: ({ column }) => column.id === 'y' })
  await g.paste('7\t8\t9')
  assert.equal(g.state().saveError, g.grid.i18n.invalidPaste)
  await g.paste('7\t8')
  assert.equal(g.state().pendingEdits.size, 1)
  assert.equal(g.state().pendingEdits.get(cellKey('a', 'x')).value, 7)
  assert.deepEqual(parseClipboardText('"a\tb"\t"c""d"\r\n'), [['a\tb', 'c"d']])
  assert.equal(parseClipboardText('"unfinished'), null)
})

test('controlled selection round-trips composite IDs without echo', t => {
  const updates = []
  const cell = { rowId: 'a::b', columnId: 'c::d' }
  const selection = { rowIds: [], cells: [cell] }
  const g = mount(t, { selection, onSelectionChange: value => updates.push(value) })
  const key = cellKey(cell.rowId, cell.columnId)
  assert.ok(g.state().selectedCells.has(key))
  assert.deepEqual(parseCellKey(key), cell)
  assert.notEqual(key, cellKey('a', 'b::c::d'))
  const text = buildCellsText([{ id: 'a' }, { id: 'a::b' }], g.state().selectedCells,
    { columnIds: ['d', 'c::d'], getValue: () => 'ok' })
  assert.equal(text, 'ok')
  g.grid.selection.clear()
  g.render({ selection: updates[0] })
  assert.equal(updates.length, 1)
})

test('export follows descending sort across pages with and without selection', t => {
  const g = mount(t, { sorting: [{ id: 'x', desc: true }], pagination: { pageIndex: 0, pageSize: 1 }, paginationMode: 'paginated' })
  const ids = () => g.grid.commands.getExportRows().map(r => r.id)
  assert.deepEqual(ids(), ['b', 'a'])
  g.render({ selection: { rowIds: ['a', 'b'], cells: [] } })
  assert.deepEqual(ids(), ['b', 'a'])
})

test('AND/OR filters keep null distinct from zero', () => {
  const filter = createExcelFilter(() => true)
  const matches = (value, join) => filter({ getValue: () => value }, 'x', {
    values: [], operator: 'equals', query: '0', join, conditions: [{ operator: 'gt', query: '2' }],
  })
  assert.equal(matches(null, 'or'), false)
  assert.equal(matches(0, 'or'), true)
  assert.equal(matches(3, 'or'), true)
  assert.equal(matches(3, 'and'), false)
})

test('data and controlled selection can change together without clearing or echoing', t => {
  const updates = []
  const g = mount(t, { onSelectionChange: selection => updates.push(selection) })
  g.render({ data: [{ id: 'c', x: 4 }], selection: { rowIds: ['c'], cells: [] } })
  assert.deepEqual([...g.state().selectedRows], ['c'])
  assert.deepEqual(updates, [])
})

test('an async validation cannot apply stale row positions after refresh', async t => {
  let release
  const validation = new Promise(resolve => { release = resolve })
  const g = mount(t, { validateEdit: () => validation })
  const editing = g.grid.editing.updateCellValue('a', 'x', 9)
  g.render({ data: [{ id: 'b', x: 8 }] })
  release()
  await assert.rejects(editing, { message: g.grid.i18n.editConflict })
  assert.equal(g.state().pendingEdits.size, 0)
  assert.equal(g.state().data[0].x, 8)
})
