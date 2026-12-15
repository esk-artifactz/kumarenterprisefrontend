import { useEffect, useMemo, useState } from 'react'
import { getItems } from '../../api/client.js'
import { createPurchase, deletePurchase, getPurchase, getPurchases, getSuppliers, updatePurchase } from '../../api/supplierPurchaseClient.js'
import { getTodayDateIST, toDateInputIST } from '../../utils/dateUtils.js'
import './Purchases.css'

function emptyLine(lineId = 'new-line') {
  return { lineId, item_id: '', quantity: '1', unit_price: '', gst: '' }
}

function emptyPurchase() {
  return { supplier_id: '', invoice_number: '', purchase_date: getTodayDateIST(), items: [emptyLine()] }
}

function getArray(result, key) {
  const records = Array.isArray(result) ? result : result?.[key] ?? result?.data?.[key] ?? result?.data
  return Array.isArray(records) ? records : null
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function normalizeSupplierRecords(result) {
  const records = getArray(result, 'suppliers')
  return records?.map((supplier, index) => ({
    id: String(supplier.id ?? supplier.supplier_id ?? index),
    name: supplier.name ?? '',
    active: supplier.active !== false,
  })) ?? null
}

function normalizeItemRecords(result) {
  const records = getArray(result, 'items')
  return records?.map((item, index) => ({
    id: String(item.id ?? item.item_id ?? index),
    name: item.item_name ?? item.name ?? '',
    unit: item.unit ?? '',
    gst: Number(item.gst ?? item.gst_percentage ?? 0),
    active: item.active !== false,
  })) ?? null
}

function normalizePurchases(result) {
  const records = getArray(result, 'purchases')
  return records?.map((purchase, index) => ({
    id: String(purchase.id ?? purchase.purchase_id ?? index),
    supplier_id: String(purchase.supplier_id ?? ''),
    supplier_name: purchase.supplier_name ?? purchase.supplier?.name ?? '',
    invoice_number: purchase.invoice_number ?? '',
    purchase_date: toDateInputIST(purchase.purchase_date ?? purchase.date),
    items: Array.isArray(purchase.items) ? purchase.items : [],
    total: Number(purchase.total ?? purchase.grand_total ?? purchase.total_amount ?? 0),
  })) ?? null
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(amount) || 0)
}

function lineAmount(line, items) {
  const item = items.find((record) => record.id === String(line.item_id))
  const gst = line.gst === '' ? item?.gst ?? 0 : Number(line.gst)
  const base = (Number(line.quantity) || 0) * (Number(line.unit_price) || 0)
  return base + base * (gst / 100)
}

function Purchases({ user, token }) {
  const [suppliers, setSuppliers] = useState([])
  const [items, setItems] = useState([])
  const [purchases, setPurchases] = useState([])
  const [form, setForm] = useState(emptyPurchase)
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState(getTodayDateIST)
  const [toDate, setToDate] = useState(getTodayDateIST)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeletingId, setIsDeletingId] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let isCurrent = true

    async function loadData() {
      if (isCurrent) {
        setIsLoading(true)
        setErrorMessage('')
      }
      try {
        const [purchaseResponse, supplierResponse, itemResponse] = await Promise.all([
          getPurchases(token, { from_date: fromDate, to_date: toDate }),
          getSuppliers(token),
          getItems(token),
        ])
        const [purchaseResult, supplierResult, itemResult] = await Promise.all([
          purchaseResponse.json().catch(() => null),
          supplierResponse.json().catch(() => null),
          itemResponse.json().catch(() => null),
        ])

        if (!purchaseResponse.ok) throw new Error(getResponseMessage(purchaseResult, 'Unable to load purchases.'))
        if (!supplierResponse.ok) throw new Error(getResponseMessage(supplierResult, 'Unable to load suppliers.'))
        if (!itemResponse.ok) throw new Error(getResponseMessage(itemResult, 'Unable to load items.'))

        const purchaseRecords = normalizePurchases(purchaseResult)
        const supplierRecords = normalizeSupplierRecords(supplierResult)
        const itemRecords = normalizeItemRecords(itemResult)
        if (!purchaseRecords || !supplierRecords || !itemRecords) {
          throw new Error('The purchase service returned an unexpected response.')
        }
        if (isCurrent) {
          setPurchases(purchaseRecords)
          setSuppliers(supplierRecords.filter((supplier) => supplier.active))
          setItems(itemRecords.filter((item) => item.active))
        }
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load purchase data.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadData()
    return () => { isCurrent = false }
  }, [fromDate, toDate, token])

  const filteredPurchases = useMemo(() => purchases.filter((purchase) =>
    (!fromDate || purchase.purchase_date >= fromDate) &&
    (!toDate || purchase.purchase_date <= toDate) &&
    [purchase.invoice_number, purchase.supplier_name]
      .some((value) => value?.toLowerCase().includes(search.toLowerCase())),
  ), [fromDate, purchases, search, toDate])

  const formTotal = form.items.reduce((sum, line) => sum + lineAmount(line, items), 0)
  const purchaseTotal = filteredPurchases.reduce((sum, purchase) => sum + Number(purchase.total || 0), 0)

  function resetForm() {
    setForm(emptyPurchase())
    setEditingId(null)
    setIsFormOpen(false)
  }

  function updatePurchaseField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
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

  function startNewPurchase() {
    setForm(emptyPurchase())
    setEditingId(null)
    setErrorMessage('')
    setSuccessMessage('')
    setIsFormOpen(true)
  }

  async function editPurchase(purchase) {
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const response = await getPurchase(purchase.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load this purchase.'))

      const record = result?.purchase ?? result?.data?.purchase ?? result?.data ?? result
      const purchaseLines = Array.isArray(record.items) ? record.items : purchase.items
      setForm({
        supplier_id: String(record.supplier_id ?? purchase.supplier_id),
        invoice_number: record.invoice_number ?? purchase.invoice_number,
        purchase_date: toDateInputIST(record.purchase_date ?? record.date ?? purchase.purchase_date),
        items: purchaseLines.map((line, index) => ({
          lineId: `${purchase.id}-${index}`,
          item_id: String(line.item_id ?? line.id ?? ''),
          quantity: String(line.quantity ?? 1),
          unit_price: String(line.unit_price ?? 0),
          gst: line.gst === undefined || line.gst === null ? '' : String(line.gst),
        })),
      })
      setEditingId(purchase.id)
      setIsFormOpen(true)
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load this purchase.')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    setIsSaving(true)

    const payload = {
      supplier_id: Number(form.supplier_id),
      invoice_number: form.invoice_number.trim(),
      purchase_date: form.purchase_date,
      last_updated_by: user?.id ?? user?.user_id ?? 1,
      items: form.items.map((line) => ({
        item_id: Number(line.item_id),
        quantity: Number(line.quantity),
        unit_price: Number(line.unit_price),
        ...(line.gst === '' ? {} : { gst: Number(line.gst) }),
      })),
    }

    try {
      const response = editingId
        ? await updatePurchase(editingId, payload, token)
        : await createPurchase(payload, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to save this purchase.'))

      const saved = result?.purchase ?? result?.data?.purchase ?? result?.data ?? result ?? {}
      const savedId = String(saved.id ?? saved.purchase_id ?? editingId ?? Date.now())
      const supplierName = suppliers.find((supplier) => supplier.id === String(payload.supplier_id))?.name ?? ''
      const total = form.items.reduce((sum, line) => sum + lineAmount(line, items), 0)
      const updatedPurchase = {
        id: savedId,
        supplier_id: String(saved.supplier_id ?? payload.supplier_id),
        supplier_name: saved.supplier_name ?? supplierName,
        invoice_number: saved.invoice_number ?? payload.invoice_number,
        purchase_date: toDateInputIST(saved.purchase_date ?? payload.purchase_date),
        items: saved.items ?? payload.items,
        total: Number(saved.total ?? saved.grand_total ?? total),
      }

      setPurchases((current) => editingId
        ? current.map((purchase) => purchase.id === editingId ? updatedPurchase : purchase)
        : [updatedPurchase, ...current],
      )
      resetForm()
      setSuccessMessage(`${updatedPurchase.invoice_number} was ${editingId ? 'updated' : 'saved'}.`)
    } catch (error) {
      setErrorMessage(error.message || 'Unable to save this purchase.')
    } finally {
      setIsSaving(false)
    }
  }

  async function removePurchase(purchase) {
    if (!window.confirm(`Delete purchase ${purchase.invoice_number || purchase.id}?`)) return
    setErrorMessage('')
    setSuccessMessage('')
    setIsDeletingId(purchase.id)

    try {
      const response = await deletePurchase(purchase.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to delete this purchase.'))

      setPurchases((current) => current.filter((item) => item.id !== purchase.id))
      if (editingId === purchase.id) resetForm()
      setSuccessMessage(`${purchase.invoice_number || 'Purchase'} deleted.`)
    } catch (error) {
      setErrorMessage(error.message || 'Unable to delete this purchase.')
    } finally {
      setIsDeletingId(null)
    }
  }

  return (
    <div className="purchases-page">
      <div className="purchases-page-header">
        <div><span className="purchases-eyebrow">PROCUREMENT</span><h1>Purchases</h1><p>Record supplier invoices and stock received.</p></div>
        <button className="purchase-primary-button" type="button" onClick={startNewPurchase} disabled={isLoading || suppliers.length === 0 || items.length === 0}><span aria-hidden="true">+</span> New purchase</button>
      </div>

      <div className="purchase-summary-row">
        <div className="purchase-summary-card"><small>PURCHASES</small><strong>{purchases.length}</strong></div>
        <div className="purchase-summary-card"><small>RECORDED TOTAL</small><strong>{formatCurrency(purchaseTotal)}</strong></div>
        <div className="purchase-summary-note">Purchase records are loaded from the configured API.</div>
      </div>

      {errorMessage && <p className="purchase-message error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="purchase-message success" role="status">{successMessage}</p>}

      {isFormOpen && (
        <section className="purchase-form-card">
          <div className="purchase-form-heading"><div><span className="purchases-eyebrow">SUPPLIER INVOICE</span><h2>{editingId ? 'Edit purchase' : 'New purchase'}</h2></div><button className="purchase-close-button" type="button" onClick={resetForm} aria-label="Close purchase form">×</button></div>
          <form className="purchase-form" onSubmit={handleSubmit}>
            <label className="purchase-field"><span>Supplier <i>*</i></span><select name="supplier_id" value={form.supplier_id} onChange={updatePurchaseField} required><option value="">Choose supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <label className="purchase-field"><span>Supplier invoice number <i>*</i></span><input name="invoice_number" value={form.invoice_number} onChange={updatePurchaseField} placeholder="e.g. INV-1001" maxLength={50} required /></label>
            <label className="purchase-field"><span>Purchase date <i>*</i></span><input name="purchase_date" type="date" value={form.purchase_date} onChange={updatePurchaseField} required /></label>

            <div className="purchase-lines purchase-field-wide">
              <div className="purchase-lines-heading"><strong>Items received</strong><button type="button" onClick={() => setForm((current) => ({ ...current, items: [...current.items, emptyLine(`line-${Date.now()}-${current.items.length}`)] }))} disabled={items.length === 0}>Add line</button></div>
              {form.items.map((line, index) => (
                <div className="purchase-line" key={line.lineId}>
                  <label className="purchase-field"><span>Item <i>*</i></span><select value={line.item_id} onChange={(event) => updateLine(line.lineId, 'item_id', event.target.value)} required><option value="">Choose item</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name}{item.unit ? ` · ${item.unit}` : ''}</option>)}</select></label>
                  <label className="purchase-field"><span>Quantity <i>*</i></span><input type="number" min="0.001" step="any" value={line.quantity} onChange={(event) => updateLine(line.lineId, 'quantity', event.target.value)} required /></label>
                  <label className="purchase-field"><span>Unit price (₹) <i>*</i></span><input type="number" min="0" step="0.01" value={line.unit_price} onChange={(event) => updateLine(line.lineId, 'unit_price', event.target.value)} placeholder="0.00" required /></label>
                  <label className="purchase-field"><span>GST (%)</span><input type="number" min="0" max="100" step="any" value={line.gst} onChange={(event) => updateLine(line.lineId, 'gst', event.target.value)} placeholder="Optional" /></label>
                  {form.items.length > 1 && <button className="purchase-remove-line" type="button" onClick={() => removeLine(line.lineId)} aria-label={`Remove item line ${index + 1}`}>Remove</button>}
                </div>
              ))}
            </div>

            <div className="purchase-total-preview purchase-field-wide"><span>Estimated line total</span><strong>{formatCurrency(formTotal)}</strong></div>
            <div className="purchase-form-actions purchase-field-wide"><button className="purchase-primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Save purchase'}</button><button className="purchase-secondary-button" type="button" onClick={resetForm}>Cancel</button></div>
          </form>
        </section>
      )}

      <section className="purchase-list-card">
        <div className="purchase-list-header"><div><h2>Purchase history</h2><p>{isLoading ? 'Loading purchases…' : `${filteredPurchases.length} purchases in range`}</p></div><div className="purchase-history-filters"><label className="purchase-date-filter"><span>From</span><input type="date" value={fromDate} onChange={(event) => { const date = event.target.value; setFromDate(date); if (toDate && date > toDate) setToDate(date) }} aria-label="Purchases from date" /></label><label className="purchase-date-filter"><span>To</span><input type="date" value={toDate} onChange={(event) => { const date = event.target.value; setToDate(date); if (fromDate && date < fromDate) setFromDate(date) }} aria-label="Purchases to date" /></label><label className="purchase-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice or supplier" aria-label="Search purchases" /></label></div></div>
        {isLoading ? <div className="purchase-empty-state">Loading purchases…</div> : filteredPurchases.length === 0 ? (
          <div className="purchase-empty-state"><strong>{search ? 'No matching purchases' : 'No purchases recorded yet'}</strong><p>{search ? 'Try another invoice number or supplier.' : 'Record a supplier invoice to begin tracking incoming stock.'}</p>{!search && <button type="button" onClick={startNewPurchase} disabled={!suppliers.length || !items.length}>Create first purchase</button>}</div>
        ) : (
          <div className="purchase-table-wrap"><table className="purchase-table"><thead><tr><th>INVOICE</th><th>DATE</th><th>SUPPLIER</th><th>LINES</th><th>TOTAL</th><th /></tr></thead><tbody>{filteredPurchases.map((purchase) => <tr key={purchase.id}><td><strong>{purchase.invoice_number}</strong></td><td>{purchase.purchase_date}</td><td>{purchase.supplier_name || suppliers.find((supplier) => supplier.id === purchase.supplier_id)?.name || 'Supplier'}</td><td>{purchase.items.length}</td><td className="purchase-total-cell">{formatCurrency(purchase.total)}</td><td className="purchase-row-actions"><button type="button" onClick={() => editPurchase(purchase)}>Edit</button><button type="button" className="purchase-delete-button" onClick={() => removePurchase(purchase)} disabled={isDeletingId === purchase.id}>{isDeletingId === purchase.id ? 'Deleting…' : 'Delete'}</button></td></tr>)}</tbody></table></div>
        )}
      </section>
    </div>
  )
}

export default Purchases
