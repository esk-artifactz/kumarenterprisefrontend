import { useEffect, useMemo, useState } from 'react'
import { createItem, getItem, getItems, updateItem } from '../../api/client.js'
import './Items.css'

const emptyItem = {
  item_name: '',
  purchase_price: '',
  selling_price: '',
  mrp: '',
  gst: '0',
  stock: '0',
  active: true,
}

function normalizeItems(result) {
  const records = Array.isArray(result) ? result : result?.items ?? result?.data?.items ?? result?.data
  if (!Array.isArray(records)) return null

  return records.map((item, index) => ({
    id: String(item.id ?? item.item_id ?? index),
    item_name: item.item_name ?? item.name ?? '',
    purchase_price: Number(item.purchase_price ?? 0),
    selling_price: Number(item.selling_price ?? 0),
    mrp: Number(item.mrp ?? 0),
    gst: Number(item.gst ?? item.gst_percentage ?? 0),
    stock: Number(item.stock ?? item.current_stock ?? 0),
    active: item.active !== false,
  }))
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(amount) || 0)
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function Items({ user, token }) {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyItem)
  const [search, setSearch] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let isCurrent = true

    async function loadItems() {
      try {
        const response = await getItems(token)
        const result = await response.json().catch(() => null)
        if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load items.'))

        const records = normalizeItems(result)
        if (!records) throw new Error('The items service returned an unexpected response.')
        if (isCurrent) setItems(records)
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load items.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadItems()
    return () => { isCurrent = false }
  }, [token])

  const filteredItems = useMemo(() => items.filter((item) =>
    [item.item_name, item.id].some((value) => String(value ?? '').toLowerCase().includes(search.toLowerCase())),
  ), [items, search])

  function closeForm() {
    setForm(emptyItem)
    setEditingId(null)
    setIsFormOpen(false)
  }

  function openAddForm() {
    setForm(emptyItem)
    setEditingId(null)
    setErrorMessage('')
    setIsFormOpen(true)
  }

  function updateField(event) {
    const { name, value, checked, type } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  async function editItem(item) {
    setErrorMessage('')
    try {
      const response = await getItem(item.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load this item.'))

      const record = result?.item ?? result?.data?.item ?? result?.data ?? result
      setForm({
        item_name: record.item_name ?? record.name ?? item.item_name,
        purchase_price: String(record.purchase_price ?? item.purchase_price),
        selling_price: String(record.selling_price ?? item.selling_price),
        mrp: String(record.mrp ?? item.mrp),
        gst: String(record.gst ?? record.gst_percentage ?? item.gst),
        stock: String(record.stock ?? record.current_stock ?? item.stock),
        active: record.active !== false,
      })
      setEditingId(item.id)
      setIsFormOpen(true)
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load this item.')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSaving(true)
    setErrorMessage('')

    const payload = {
      item_name: form.item_name.trim(),
      purchase_price: Number(form.purchase_price) || 0,
      selling_price: Number(form.selling_price) || 0,
      mrp: Number(form.mrp) || 0,
      gst: Number(form.gst) || 0,
      stock: Number(form.stock) || 0,
      active: form.active,
      last_updated_by: user?.id ?? user?.user_id ?? 1,
    }

    try {
      const response = editingId
        ? await updateItem(editingId, payload, token)
        : await createItem(payload, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to save this item.'))

      const saved = result?.item ?? result?.data?.item ?? result?.data ?? result ?? {}
      const savedItem = normalizeItems([{ ...payload, ...saved, id: saved.id ?? saved.item_id ?? editingId ?? Date.now() }])?.[0]
      setItems((current) => editingId
        ? current.map((item) => item.id === editingId ? savedItem : item)
        : [savedItem, ...current],
      )
      closeForm()
    } catch (error) {
      setErrorMessage(error.message || 'Unable to save this item.')
    } finally {
      setIsSaving(false)
    }
  }

  const lowStockCount = items.filter((item) => item.active && item.stock <= 0).length

  return (
    <div className="items-page">
      <div className="items-page-header">
        <div><span className="items-eyebrow">INVENTORY</span><h1>Items &amp; Stock</h1><p>Manage your item catalogue, prices, GST and current stock.</p></div>
        <button className="items-primary-button" type="button" onClick={openAddForm} disabled={isLoading}><span aria-hidden="true">+</span> Add item</button>
      </div>

      <div className="items-summary-row">
        <div className="items-summary-card"><small>TOTAL ITEMS</small><strong>{items.length}</strong></div>
        <div className="items-summary-card"><small>OUT OF STOCK</small><strong>{lowStockCount}</strong></div>
        <div className="items-summary-note">Items and stock are loaded from the inventory API.</div>
      </div>

      {errorMessage && <p className="items-message error" role="alert">{errorMessage}</p>}

      {isFormOpen && (
        <section className="items-form-card">
          <div className="items-form-heading"><div><span className="items-eyebrow">ITEM DETAILS</span><h2>{editingId ? 'Edit item' : 'Add an item'}</h2></div><button type="button" className="items-close-button" onClick={closeForm} aria-label="Close item form">×</button></div>
          <form className="items-form" onSubmit={handleSubmit}>
            <label className="items-field items-field-wide"><span>Item name <i>*</i></span><input name="item_name" value={form.item_name} onChange={updateField} placeholder="e.g. LPG 14kg" maxLength={100} required /></label>
            <label className="items-field"><span>Purchase price (₹)</span><input name="purchase_price" type="number" min="0" step="0.01" value={form.purchase_price} onChange={updateField} placeholder="0.00" /></label>
            <label className="items-field"><span>Selling price (₹)</span><input name="selling_price" type="number" min="0" step="0.01" value={form.selling_price} onChange={updateField} placeholder="0.00" /></label>
            <label className="items-field"><span>MRP (₹)</span><input name="mrp" type="number" min="0" step="0.01" value={form.mrp} onChange={updateField} placeholder="0.00" /></label>
            <label className="items-field"><span>GST (%)</span><select name="gst" value={form.gst} onChange={updateField}><option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option></select></label>
            <label className="items-field"><span>Stock</span><input name="stock" type="number" min="0" step="any" value={form.stock} onChange={updateField} required /></label>
            <label className="items-active-field"><input name="active" type="checkbox" checked={form.active} onChange={updateField} /><span>Active item</span></label>
            <div className="items-form-actions items-field-wide"><button className="items-primary-button" type="submit" disabled={isSaving || isLoading}>{isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Save item'}</button><button className="items-secondary-button" type="button" onClick={closeForm}>Cancel</button></div>
          </form>
        </section>
      )}

      <section className="items-list-card">
        <div className="items-list-header"><div><h2>Item catalogue</h2><p>{items.length} saved {items.length === 1 ? 'item' : 'items'}</p></div><label className="items-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search items" aria-label="Search items" /></label></div>
        {isLoading ? (
          <div className="items-empty-state"><strong>Loading items…</strong></div>
        ) : filteredItems.length === 0 ? (
          <div className="items-empty-state"><span className="items-empty-icon" aria-hidden="true">I</span><strong>{search ? 'No matching items' : 'No items added yet'}</strong><p>{search ? 'Try a different item name.' : 'Add your first item to start tracking stock.'}</p>{!search && <button type="button" onClick={openAddForm}>Add your first item</button>}</div>
        ) : (
          <div className="items-table-wrap"><table className="items-table"><thead><tr><th>ITEM</th><th>STOCK</th><th>PURCHASE PRICE</th><th>SELLING PRICE</th><th>MRP</th><th>GST</th><th>STATUS</th><th /></tr></thead><tbody>{filteredItems.map((item) => (
            <tr key={item.id}><td><div className="item-name-cell"><span>I</span><div><strong>{item.item_name}</strong><small>Item #{item.id}</small></div></div></td><td>{item.stock}</td><td>{formatCurrency(item.purchase_price)}</td><td>{formatCurrency(item.selling_price)}</td><td>{formatCurrency(item.mrp)}</td><td>{item.gst}%</td><td><span className={`item-status-pill${!item.active ? ' inactive' : item.stock <= 0 ? ' low' : ' active'}`}>{!item.active ? 'Inactive' : item.stock <= 0 ? 'Out of stock' : 'In stock'}</span></td><td className="items-row-actions"><button type="button" onClick={() => editItem(item)}>Edit</button></td></tr>
          ))}</tbody></table></div>
        )}
      </section>
      <p className="items-storage-note">Items and stock are managed by the configured API host.</p>
    </div>
  )
}

export default Items
