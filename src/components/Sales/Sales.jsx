import { useEffect, useMemo, useState } from 'react'
import { getItems, getUnitConfigurations } from '../../api/client.js'
import { createSale, deleteSale, getCustomers, getSale, getSales } from '../../api/customerSalesApi.js'
import { useUnitConfiguration } from '../../context/UnitConfigurationContext.jsx'
import { getTodayDateIST, toDateInputIST } from '../../utils/dateUtils.js'
import './Sales.css'

function getRecords(result, key) {
  const records = Array.isArray(result) ? result : result?.[key] ?? result?.data?.[key] ?? result?.data
  return Array.isArray(records) ? records : null
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function createLine(lineId = 'sale-line') {
  return { lineId, item_id: '', quantity: '1', unit_price: '', gst: '' }
}

function createForm() {
  return { customer_id: '', payment_mode: 'Credit', sale_date: getTodayDateIST(), items: [createLine()] }
}

function normalizeCustomer(customer, index) {
  return {
    id: String(customer.id ?? customer.customer_id ?? index),
    name: customer.name ?? '',
    phone: customer.phone ?? '',
  }
}

function normalizeItem(item, index) {
  return {
    id: String(item.id ?? item.item_id ?? index),
    name: item.item_name ?? item.name ?? '',
    unitId: String(item.unit_id ?? ''),
    unit: item.unit_name ?? item.unit ?? '',
    sellingPrice: Number(item.selling_price ?? 0),
    gst: Number(item.gst ?? item.gst_percentage ?? 0),
    active: item.active !== false,
  }
}

function normalizeSale(sale, index, customers) {
  const customerId = String(sale.customer_id ?? '')
  return {
    id: String(sale.id ?? sale.sale_id ?? index),
    invoice_number: sale.invoice_number ?? sale.invoice ?? '',
    customer_id: customerId,
    customer_name: sale.customer_name || customers.find((customer) => customer.id === customerId)?.name || (customerId ? 'Customer' : 'Walk-in'),
    payment_mode: sale.payment_mode ?? '—',
    sale_date: toDateInputIST(sale.sale_date ?? sale.created_at),
    items: Array.isArray(sale.items) ? sale.items : [],
    total: Number(sale.total ?? sale.grand_total ?? sale.total_amount ?? 0),
  }
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0)
}

function Sales({ user, token, onNavigate }) {
  const { setConfiguration } = useUnitConfiguration()
  const [customers, setCustomers] = useState([])
  const [items, setItems] = useState([])
  const [sales, setSales] = useState([])
  const [form, setForm] = useState(createForm)
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState(getTodayDateIST)
  const [toDate, setToDate] = useState(getTodayDateIST)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [selectedSale, setSelectedSale] = useState(null)

  useEffect(() => {
    let isCurrent = true

    async function loadSalesData() {
      if (isCurrent) {
        setIsLoading(true)
        setErrorMessage('')
      }
      try {
        const [customerResponse, itemResponse, salesResponse, unitsResponse] = await Promise.all([
          getCustomers(token),
          getItems(token),
          getSales(token, { from_date: fromDate, to_date: toDate }),
          getUnitConfigurations(token),
        ])
        const [customerResult, itemResult, salesResult, unitsResult] = await Promise.all([
          customerResponse.json().catch(() => null),
          itemResponse.json().catch(() => null),
          salesResponse.json().catch(() => null),
          unitsResponse.json().catch(() => null),
        ])

        if (!customerResponse.ok) throw new Error(getResponseMessage(customerResult, 'Unable to load customers.'))
        if (!itemResponse.ok) throw new Error(getResponseMessage(itemResult, 'Unable to load items.'))
        if (!salesResponse.ok) throw new Error(getResponseMessage(salesResult, 'Unable to load sales.'))

        const customerRows = getRecords(customerResult, 'customers')
        const itemRows = getRecords(itemResult, 'items')
        const salesRows = getRecords(salesResult, 'sales')
        const unitRows = unitsResponse.ok ? getRecords(unitsResult, 'configurations') : []
        if (!customerRows || !itemRows || !salesRows) throw new Error('The sales service returned an unexpected response.')
        if (!isCurrent) return

        const configuredUnits = (unitRows ?? [])
          .filter((unit) => unit.active !== false && (unit.unit_name ?? unit.name))
          .map((unit, index) => ({
            id: String(unit.id ?? unit.configuration_id ?? unit.unit ?? index),
            name: unit.unit_name ?? unit.name,
          }))
        const unitNamesById = new Map(configuredUnits.map((unit) => [unit.id, unit.name]))
        const loadedCustomers = customerRows.map(normalizeCustomer)
        const loadedItems = itemRows.map((item, index) => {
          const normalizedItem = normalizeItem(item, index)
          return {
            ...normalizedItem,
            unit: normalizedItem.unit || unitNamesById.get(normalizedItem.unitId) || '',
          }
        }).filter((item) => item.active)

        setCustomers(loadedCustomers)
        setItems(loadedItems)
        setSales(salesRows.map((sale, index) => normalizeSale(sale, index, loadedCustomers)))
        if (unitsResponse.ok) setConfiguration({ units: configuredUnits })
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load sales data.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadSalesData()
    return () => { isCurrent = false }
  }, [fromDate, setConfiguration, toDate, token])

  const filteredSales = useMemo(() => sales.filter((sale) =>
    (!fromDate || sale.sale_date >= fromDate) &&
    (!toDate || sale.sale_date <= toDate) &&
    [sale.invoice_number, sale.customer_name, sale.payment_mode]
      .some((value) => value?.toLowerCase().includes(search.toLowerCase())),
  ), [fromDate, sales, search, toDate])

  const lineTotal = (line) => {
    const item = items.find((entry) => entry.id === String(line.item_id))
    const price = line.unit_price === '' ? item?.sellingPrice ?? 0 : Number(line.unit_price)
    const gst = line.gst === '' ? item?.gst ?? 0 : Number(line.gst)
    const taxable = (Number(line.quantity) || 0) * price
    return taxable + taxable * gst / 100
  }
  const estimatedTotal = form.items.reduce((sum, line) => sum + lineTotal(line), 0)

  function closeForm() {
    setForm(createForm())
    setIsFormOpen(false)
  }

  function updateLine(lineId, field, value) {
    setForm((current) => ({
      ...current,
      items: current.items.map((line) => line.lineId === lineId ? { ...line, [field]: value } : line),
    }))
  }

  function removeLine(lineId) {
    setForm((current) => ({ ...current, items: current.items.filter((line) => line.lineId !== lineId) }))
  }

  function startNewSale() {
    setForm({ ...createForm(), customer_id: customers[0]?.id ?? '', payment_mode: customers.length ? 'Credit' : 'Cash' })
    setErrorMessage('')
    setSuccessMessage('')
    setIsFormOpen(true)
  }

  function updateCustomerSelection(event) {
    const customerId = event.target.value
    setForm((current) => ({
      ...current,
      customer_id: customerId,
      payment_mode: customerId || current.payment_mode !== 'Credit' ? current.payment_mode : 'Cash',
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (form.payment_mode === 'Credit' && !form.customer_id) {
      setErrorMessage('Select a customer for a Credit sale.')
      return
    }
    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    const payload = {
      ...(form.customer_id ? { customer_id: Number(form.customer_id) } : {}),
      payment_mode: form.payment_mode || 'Cash',
      sale_date: form.sale_date,
      created_by: user?.id ?? user?.user_id ?? 1,
      items: form.items.map((line) => ({
        item_id: Number(line.item_id),
        quantity: Number(line.quantity),
        ...(line.unit_price === '' ? {} : { unit_price: Number(line.unit_price) }),
        ...(line.gst === '' ? {} : { gst: Number(line.gst) }),
      })),
    }

    try {
      const response = await createSale(payload, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to save this sale.'))

      const saved = result?.sale ?? result?.data?.sale ?? result?.data ?? result ?? {}
      const created = normalizeSale({
        ...payload,
        ...saved,
        id: saved.id ?? saved.sale_id ?? Date.now(),
        customer_id: saved.customer_id ?? payload.customer_id,
        customer_name: saved.customer_name ?? customers.find((customer) => customer.id === String(payload.customer_id))?.name,
        total: saved.total ?? saved.grand_total ?? estimatedTotal,
      }, sales.length, customers)
      setSales((current) => [created, ...current])
      closeForm()
      setSuccessMessage('Sale saved.')
    } catch (error) {
      setErrorMessage(error.message || 'Unable to save this sale.')
    } finally {
      setIsSaving(false)
    }
  }

  async function viewSale(sale) {
    setErrorMessage('')
    try {
      const response = await getSale(sale.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load sale details.'))
      const record = result?.sale ?? result?.data?.sale ?? result?.data ?? result
      setSelectedSale(normalizeSale({ ...sale, ...record }, 0, customers))
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load sale details.')
    }
  }

  async function removeSale(sale) {
    if (!window.confirm(`Delete sale ${sale.invoice_number || sale.id}?`)) return
    setErrorMessage('')
    try {
      const response = await deleteSale(sale.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to delete this sale.'))
      setSales((current) => current.filter((item) => item.id !== sale.id))
      setSelectedSale(null)
      setSuccessMessage('Sale deleted.')
    } catch (error) {
      setErrorMessage(error.message || 'Unable to delete this sale.')
    }
  }

  const canCreateSale = items.length > 0 && !isLoading

  return (
    <div className="sales-page">
      <div className="sales-page-header">
        <div><span className="sales-eyebrow">REVENUE</span><h1>Sales</h1><p>Create sales for existing customers and tracked items.</p></div>
        <button className="sales-primary-button" type="button" onClick={startNewSale} disabled={!canCreateSale}><span aria-hidden="true">+</span> New sale</button>
      </div>

      <div className="sales-summary-row">
        <div className="sales-summary-card"><span className="sales-summary-icon">₹</span><span><small>RECORDED SALES</small><strong>{sales.length}</strong></span></div>
        <div className="sales-summary-card"><span><small>RECORDED TOTAL</small><strong>{formatCurrency(sales.reduce((sum, sale) => sum + sale.total, 0))}</strong></span></div>
        <div className="sales-summary-note">Credit is selected by default. Cash walk-in sales can be recorded without a customer.</div>
      </div>

      {!items.length && !isLoading && (
        <div className="sales-prerequisite-note">
          <span>Add at least one active item before creating a sale. Credit sales require a customer; Cash supports walk-ins.</span>
          {!customers.length && <button type="button" onClick={() => onNavigate('customers')}>Open Customers</button>}
          <button type="button" onClick={() => onNavigate('inventory')}>Open Items &amp; Stock</button>
        </div>
      )}
      {!customers.length && items.length > 0 && !isLoading && <p className="sales-prerequisite-note">No customers are set up. You can record walk-in sales using Cash; add a customer to use Credit.</p>}
      {errorMessage && <p className="sales-feedback error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="sales-feedback success" role="status">{successMessage}</p>}

      {isFormOpen && (
        <section className="sales-form-card">
          <div className="sales-form-heading"><div><span className="sales-eyebrow">NEW TRANSACTION</span><h2>Create a sale</h2></div><button className="sales-close-button" type="button" onClick={closeForm} aria-label="Close sale form">×</button></div>
          <form className="sales-form" onSubmit={handleSubmit}>
            <label className="sales-field sales-field-wide"><span>Customer {form.payment_mode === 'Credit' && <i>*</i>}</span><select value={form.customer_id} onChange={updateCustomerSelection} required={form.payment_mode === 'Credit'}><option value="">Walk-in / no customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ''}</option>)}</select></label>
            <label className="sales-field"><span>Payment mode</span><select value={form.payment_mode} onChange={(event) => setForm((current) => ({ ...current, payment_mode: event.target.value }))}><option value="Credit">Credit (not paid)</option><option value="Cash">Cash</option><option value="Card">Card</option><option value="UPI">UPI</option></select></label>
            <label className="sales-field"><span>Sale date <i>*</i></span><input type="date" value={form.sale_date} onChange={(event) => setForm((current) => ({ ...current, sale_date: event.target.value }))} required /></label>

            <div className="sale-lines sales-field-wide">
              <div className="sale-lines-heading"><strong>Items</strong><button type="button" onClick={() => setForm((current) => ({ ...current, items: [...current.items, createLine(`sale-line-${Date.now()}-${current.items.length}`)] }))}>Add item</button></div>
              {form.items.map((line, index) => (
                <div className="sale-line" key={line.lineId}>
                  <label className="sales-field"><span>Item <i>*</i></span><select value={line.item_id} onChange={(event) => updateLine(line.lineId, 'item_id', event.target.value)} required><option value="">Select an item</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="sales-field"><span>Quantity <i>*</i></span><input type="number" min="0.001" step="any" value={line.quantity} onChange={(event) => updateLine(line.lineId, 'quantity', event.target.value)} required /></label>
                  <label className="sales-field"><span>Unit price (₹)</span><input type="number" min="0" step="0.01" value={line.unit_price} onChange={(event) => updateLine(line.lineId, 'unit_price', event.target.value)} placeholder="Use item price" /></label>
                  <label className="sales-field"><span>GST (%)</span><input type="number" min="0" max="100" step="any" value={line.gst} onChange={(event) => updateLine(line.lineId, 'gst', event.target.value)} placeholder="Use item GST" /></label>
                  {form.items.length > 1 && <button className="sale-remove-line" type="button" onClick={() => removeLine(line.lineId)} aria-label={`Remove item line ${index + 1}`}>Remove</button>}
                </div>
              ))}
            </div>

            <div className="sale-total-preview"><span>Estimated total</span><strong>{formatCurrency(estimatedTotal)}</strong></div>
            <div className="sales-form-actions sales-field-wide"><button className="sales-primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save sale'}</button><button className="sales-secondary-button" type="button" onClick={closeForm}>Cancel</button></div>
          </form>
        </section>
      )}

      {selectedSale && (
        <section className="sale-details-card"><div><h2>{selectedSale.invoice_number || `Sale ${selectedSale.id}`}</h2><p>{selectedSale.customer_name || 'Customer'} · {selectedSale.sale_date || 'Date not provided'}</p></div><div>{selectedSale.items.map((line, index) => <span key={`${line.item_id ?? line.id}-${index}`}>{line.item_name || line.name || `Item ${line.item_id}`} × {line.quantity}</span>)}</div><button className="sales-secondary-button" type="button" onClick={() => setSelectedSale(null)}>Close</button></section>
      )}

      <section className="sales-list-card">
        <div className="sales-list-header"><div><h2>Sales history</h2><p>{isLoading ? 'Loading sales…' : `${filteredSales.length} sales in range`}</p></div><div className="sales-history-filters"><label className="sales-date-filter"><span>From</span><input type="date" value={fromDate} onChange={(event) => { const date = event.target.value; setFromDate(date); if (toDate && date > toDate) setToDate(date) }} aria-label="Sales from date" /></label><label className="sales-date-filter"><span>To</span><input type="date" value={toDate} onChange={(event) => { const date = event.target.value; setToDate(date); if (fromDate && date < fromDate) setFromDate(date) }} aria-label="Sales to date" /></label><label className="sales-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer or sale" aria-label="Search sales" /></label></div></div>
        {isLoading ? (
          <div className="sales-empty-state">Loading sales…</div>
        ) : filteredSales.length === 0 ? (
          <div className="sales-empty-state"><span className="sales-empty-icon" aria-hidden="true">₹</span><strong>{search ? 'No matching sales' : 'No sales recorded yet'}</strong><p>{search ? 'Try a different customer or invoice.' : 'Sales you create for a customer will appear here.'}</p>{!search && <button type="button" onClick={startNewSale} disabled={!canCreateSale}>Create the first sale</button>}</div>
        ) : !isLoading && (
          <div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>SALE</th><th>DATE</th><th>CUSTOMER</th><th>PAYMENT</th><th>TOTAL</th><th /></tr></thead><tbody>{filteredSales.map((sale) => <tr key={sale.id}><td><strong>{sale.invoice_number || `Sale ${sale.id}`}</strong></td><td>{sale.sale_date || '—'}</td><td>{sale.customer_name || customers.find((customer) => customer.id === sale.customer_id)?.name || 'Customer'}</td><td><span className="sales-payment-pill">{sale.payment_mode}</span></td><td className="sales-total-cell">{formatCurrency(sale.total)}</td><td className="sales-row-actions"><button type="button" onClick={() => viewSale(sale)}>View</button><button type="button" onClick={() => removeSale(sale)}>Delete</button></td></tr>)}</tbody></table></div>
        )}
      </section>
    </div>
  )
}

export default Sales
