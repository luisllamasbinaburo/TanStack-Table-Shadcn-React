import { useEffect, useMemo, useState } from 'react'
import type { PaginationState, SortingState } from '@tanstack/react-table'
import { RefreshCw, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RatingDisplay } from '@/components/RatingDisplay'
import { DataGrid, type DataGridDensity, type DataGridSelectionMode, type DataGridToolbarMode } from '@/datagrid'
import { products } from './data'
import { exampleProducts, rowStyleColumns, templateColumns, type ExampleProduct } from './examples'
import { productGridColumns, productGridFieldCount } from './productGrid'
import type { Product } from './types'
import './App.css'

const currencyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

const STATUS_CLASS: Record<string, string> = { 'In Stock': 'ok', 'Low Stock': 'low', 'Out of Stock': 'out' }
const INVENTORY_VARIANT = { INSTOCK: 'success', LOWSTOCK: 'warning', OUTOFSTOCK: 'destructive' } as const

function stockVariant(product: ExampleProduct) {
  if (product.quantity === 0) return 'destructive'
  if (product.quantity < 10) return 'warning'
  return 'success'
}

function rowClass(product: ExampleProduct) {
  return {
    'stock-row-low': product.quantity > 0 && product.quantity < 10,
    'stock-row-out': product.quantity === 0,
  }
}

function rowStyle(product: ExampleProduct) {
  return product.quantity > 50 ? { background: '#f0fdf4' } : undefined
}

function SearchInput(props: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  return (
    <Input
      className={`external-grid-search ${props.className ?? ''}`}
      icon={<Search />}
      type="search"
      value={props.value}
      placeholder={props.placeholder}
      aria-label={props.placeholder}
      onChange={(event) => props.onChange(event.target.value)}
    />
  )
}

export function App() {
  const [gridProducts, setGridProducts] = useState<Product[]>(products)
  const [gridSorting, setGridSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }])
  const [gridPagination, setGridPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 100 })
  const [gridGlobalFilter, setGridGlobalFilter] = useState('')
  const [isLoadingData, setIsLoadingData] = useState(true)

  const [denseGlobalFilter, setDenseGlobalFilter] = useState('')
  const [denseToolbarMode, setDenseToolbarMode] = useState<DataGridToolbarMode>('default')
  const [denseSelectionMode, setDenseSelectionMode] = useState<DataGridSelectionMode>('row')
  const [demoDensity, setDemoDensity] = useState<DataGridDensity>('normal')
  const [denseLoading, setDenseLoading] = useState(false)

  const productCount = new Intl.NumberFormat('es-ES').format(gridProducts.length)
  const denseProducts = useMemo(() => gridProducts.slice(0, 250), [gridProducts])
  const categoryOptions = useMemo(
    () => Array.from(new Set(gridProducts.map((product) => product.category))).sort((a, b) => a.localeCompare(b)),
    [gridProducts]
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoadingData(false), 450)
    return () => window.clearTimeout(timer)
  }, [])

  function previewDenseLoading() {
    setDenseLoading(true)
    window.setTimeout(() => setDenseLoading(false), 1400)
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <div>
          <p className="eyebrow">shadcn/ui + TanStack Table</p>
          <h1>Inventario de productos</h1>
        </div>
        <div className="header-tools">
          <SearchInput value={gridGlobalFilter} onChange={setGridGlobalFilter} placeholder="Filtrar inventario..." />
          <div className="header-metrics" aria-label="Resumen">
            <span>{productCount} items</span>
            <span>{productGridFieldCount} campos</span>
          </div>
        </div>
      </header>

      <main className="page-stack">
        <section className="workspace">
          <DataGrid
            data={gridProducts}
            onDataChange={setGridProducts}
            sorting={gridSorting}
            onSortingChange={setGridSorting}
            pagination={gridPagination}
            onPaginationChange={setGridPagination}
            globalFilter={gridGlobalFilter}
            onGlobalFilterChange={setGridGlobalFilter}
            columns={productGridColumns}
            rowKey="id"
            loading={isLoadingData}
            currency="USD"
            pageSizeOptions={[50, 100, 250, 500]}
            enableColumnReorder
            storageKey="demo-grid"
            cells={{
              status: ({ value, formattedValue }) => (
                <span className={`custom-status ${STATUS_CLASS[String(value)] ?? 'neutral'}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {formattedValue}
                </span>
              ),
              category: ({ value, updateValue }) => (
                <Select value={String(value ?? '')} onValueChange={updateValue}>
                  <SelectTrigger className="category-cell-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categoryOptions.map((category) => (
                      <SelectItem key={category} value={category}>{category}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            }}
          />
        </section>

        <section className="example-section">
          <div className="example-header">
            <div>
              <p className="eyebrow">shadcn/ui parity</p>
              <h2>Templates de producto</h2>
            </div>
            <Button variant="secondary" size="icon-sm" aria-label="Actualizar">
              <RefreshCw />
            </Button>
          </div>

          <DataGrid
            className="demo-grid"
            data={exampleProducts}
            columns={templateColumns}
            rowKey="id"
            initialPagination={{ pageIndex: 0, pageSize: 5 }}
            pageSizeOptions={[5, 10]}
            emptyText="No products found."
            cells={{
              image: ({ value }) => (
                <img
                  className="prime-product-image"
                  src={`https://primefaces.org/cdn/primevue/images/product/${value}`}
                  alt={String(value)}
                />
              ),
              price: ({ value }) => currencyFormatter.format(Number(value)),
              rating: ({ value }) => <RatingDisplay value={Number(value)} />,
              inventoryStatus: ({ value }) => (
                <Badge variant={INVENTORY_VARIANT[value as ExampleProduct['inventoryStatus']] ?? 'default'}>
                  {String(value)}
                </Badge>
              ),
            }}
          />

          <div className="example-footer">In total there are {exampleProducts.length} products.</div>
        </section>

        <section className="example-section">
          <div className="example-header">
            <div>
              <p className="eyebrow">shadcn/ui parity</p>
              <h2>Row class, row style y badge</h2>
            </div>
          </div>

          <DataGrid
            className="demo-grid"
            data={exampleProducts}
            columns={rowStyleColumns}
            rowKey="id"
            rowClass={rowClass}
            rowStyle={rowStyle}
            initialPagination={{ pageIndex: 0, pageSize: 5 }}
            pageSizeOptions={[5, 10]}
            cells={{
              quantity: ({ value, row }) => <Badge variant={stockVariant(row)}>{String(Number(value))}</Badge>,
            }}
          />
        </section>

        <section className="example-section">
          <div className="example-header">
            <div>
              <p className="eyebrow">Configuración visual</p>
              <h2>Variantes de toolbar</h2>
            </div>
            <SearchInput
              className="example-search"
              value={denseGlobalFilter}
              onChange={setDenseGlobalFilter}
              placeholder="Buscador externo..."
            />
          </div>

          <div className="demo-options" aria-label="Opciones de la toolbar">
            <label>
              Toolbar
              <select value={denseToolbarMode} onChange={(event) => setDenseToolbarMode(event.target.value as DataGridToolbarMode)}>
                <option value="default">Por defecto</option>
                <option value="expanded">Expandida</option>
                <option value="compact">Compacta</option>
              </select>
            </label>
            <label>
              Selección
              <select value={denseSelectionMode} onChange={(event) => setDenseSelectionMode(event.target.value as DataGridSelectionMode)}>
                <option value="row">Filas</option>
                <option value="cell">Celdas</option>
                <option value="none">Sin selección</option>
              </select>
            </label>
            <label>
              Densidad
              <select value={demoDensity} onChange={(event) => setDemoDensity(event.target.value as DataGridDensity)}>
                <option value="large">Grande</option>
                <option value="normal">Normal</option>
                <option value="dense">Condensada</option>
              </select>
            </label>
            <button className="demo-option-button" type="button" onClick={previewDenseLoading}>
              Probar loading mask
            </button>
            <span className="example-note">El estado inicial reproduce el aspecto recomendado de Ideo.</span>
          </div>

          <DataGrid
            className="demo-grid dense-demo-grid"
            globalFilter={denseGlobalFilter}
            onGlobalFilterChange={setDenseGlobalFilter}
            data={denseProducts}
            columns={productGridColumns}
            toolbarMode={denseToolbarMode}
            selectionMode={denseSelectionMode}
            loading={denseLoading}
            rowKey="id"
            density={demoDensity}
            stripedRows
            verticalLines
            currency="USD"
            enableColumnReorder
            storageKey="demo-grid-compact"
            ariaLabel="Inventario compacto"
            initialPagination={{ pageIndex: 0, pageSize: 10 }}
            pageSizeOptions={[10, 25, 50]}
          />
        </section>
      </main>
    </div>
  )
}
