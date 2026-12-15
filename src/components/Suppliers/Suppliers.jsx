import { useEffect, useMemo, useState } from 'react'
import { createSupplier, getSuppliers, updateSupplier } from '../../api/supplierPurchaseClient.js'
import './Suppliers.css'

const emptySupplier = {
  name: '',
  phone: '',
  gstin: '',
  address: '',
  active: true,
}

function normalizeSuppliers(result) {
  const records = Array.isArray(result) ? result : result?.suppliers ?? result?.data?.suppliers ?? result?.data
  if (!Array.isArray(records)) return null

  return records.map((supplier, index) => ({
    id: String(supplier.id ?? supplier.supplier_id ?? index),
    name: supplier.name ?? '',
    phone: supplier.phone ?? '',
    gstin: supplier.gstin ?? '',
    address: supplier.address ?? '',
    active: supplier.active !== false,
  }))
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function Suppliers({ user, token }) {
  const [suppliers, setSuppliers] = useState([])
  const [form, setForm] = useState(emptySupplier)
  const [search, setSearch] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let isCurrent = true

    async function loadSuppliers() {
      try {
        const response = await getSuppliers(token)
        const result = await response.json().catch(() => null)
        if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load suppliers.'))

        const records = normalizeSuppliers(result)
        if (!records) throw new Error('The supplier service returned an unexpected response.')
        if (isCurrent) setSuppliers(records)
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load suppliers.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadSuppliers()
    return () => { isCurrent = false }
  }, [token])

  const filteredSuppliers = useMemo(() => suppliers.filter((supplier) =>
    [supplier.name, supplier.phone, supplier.gstin]
      .some((value) => value?.toLowerCase().includes(search.toLowerCase())),
  ), [suppliers, search])

  function updateField(event) {
    const { name, value, checked, type } = event.target
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : name === 'gstin' ? value.toUpperCase() : value,
    }))
  }

  function resetForm() {
    setForm(emptySupplier)
    setEditingId(null)
    setIsFormOpen(false)
  }

  function editSupplier(supplier) {
    setForm({ ...emptySupplier, ...supplier })
    setEditingId(supplier.id)
    setErrorMessage('')
    setSuccessMessage('')
    setIsFormOpen(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      gstin: form.gstin.trim() || null,
      address: form.address.trim() || null,
      last_updated_by: user?.id ?? user?.user_id ?? 1,
    }
    const requestBody = editingId ? { ...payload, active: form.active } : payload

    try {
      const response = editingId
        ? await updateSupplier(editingId, requestBody, token)
        : await createSupplier(requestBody, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to save this supplier.'))

      const saved = result?.supplier ?? result?.data?.supplier ?? result?.data ?? result ?? {}
      const supplier = normalizeSuppliers([{ ...requestBody, ...saved, id: saved.id ?? saved.supplier_id ?? editingId ?? Date.now() }])?.[0]
      setSuppliers((current) => editingId
        ? current.map((item) => item.id === editingId ? supplier : item)
        : [supplier, ...current],
      )
      setSuccessMessage(`${supplier.name} was ${editingId ? 'updated' : 'saved'}.`)
      resetForm()
    } catch (error) {
      setErrorMessage(error.message || 'Unable to save this supplier.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="suppliers-page">
      <div className="suppliers-page-header">
        <div>
          <span className="suppliers-eyebrow">PURCHASING</span>
          <h1>Suppliers</h1>
          <p>Keep supplier contact, address, and GST details together.</p>
        </div>
        <button className="supplier-primary-button" type="button" onClick={() => { resetForm(); setIsFormOpen(true) }} disabled={isLoading}>
          <span aria-hidden="true">+</span> Add supplier
        </button>
      </div>

      <div className="supplier-summary-row">
        <div className="supplier-summary-card"><span className="supplier-summary-icon">S</span><span><small>SUPPLIERS</small><strong>{suppliers.length}</strong></span></div>
        <div className="supplier-summary-note">GST number is optional. Supplier records are managed by the API.</div>
      </div>

      {isFormOpen && (
        <section className="supplier-form-card">
          <div className="supplier-form-heading">
            <div><span className="suppliers-eyebrow">SUPPLIER DETAILS</span><h2>{editingId ? 'Edit supplier' : 'Add a supplier'}</h2></div>
            <button className="supplier-close-button" type="button" onClick={resetForm} aria-label="Close supplier form">×</button>
          </div>
          <form className="supplier-form" onSubmit={handleSubmit}>
            <label className="supplier-field supplier-field-wide"><span>Supplier name <i>*</i></span><input name="name" value={form.name} onChange={updateField} placeholder="e.g. Assam Tea Co" maxLength={100} required /></label>
            <label className="supplier-field"><span>Phone number</span><input name="phone" type="tel" value={form.phone} onChange={updateField} placeholder="Phone number" autoComplete="tel" maxLength={20} /></label>
            <label className="supplier-field"><span>GSTIN <small>Optional</small></span><input name="gstin" value={form.gstin} onChange={updateField} placeholder="15-character GSTIN" maxLength={15} pattern="[0-9A-Z]{15}" title="Enter a 15-character GSTIN or leave blank" /></label>
            <label className="supplier-field supplier-field-wide"><span>Address</span><textarea name="address" value={form.address} onChange={updateField} placeholder="Supplier address" rows="2" maxLength={240} /></label>
            <label className="supplier-active-field"><input name="active" type="checkbox" checked={form.active} onChange={updateField} /><span>Active supplier</span></label>
            <div className="supplier-form-actions supplier-field-wide">
              <button className="supplier-primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Save supplier'}</button>
              <button className="supplier-secondary-button" type="button" onClick={resetForm}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {errorMessage && <p className="supplier-feedback error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="supplier-feedback success" role="status">{successMessage}</p>}

      <section className="supplier-list-card">
        <div className="supplier-list-header">
          <div><h2>Supplier directory</h2><p>{isLoading ? 'Loading suppliers…' : `${suppliers.length} saved ${suppliers.length === 1 ? 'supplier' : 'suppliers'}`}</p></div>
          <label className="supplier-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search suppliers" aria-label="Search suppliers" /></label>
        </div>
        {!isLoading && filteredSuppliers.length === 0 ? (
          <div className="supplier-empty-state"><span className="supplier-empty-icon" aria-hidden="true">S</span><strong>{search ? 'No matching suppliers' : 'No suppliers added yet'}</strong><p>{search ? 'Try another name, phone number, or GSTIN.' : 'Add your first supplier to use it in purchase entries.'}</p>{!search && <button type="button" onClick={() => setIsFormOpen(true)}>Add your first supplier</button>}</div>
        ) : !isLoading && (
          <div className="supplier-table-wrap">
            <table className="supplier-table">
              <thead><tr><th>SUPPLIER</th><th>GSTIN</th><th>PHONE</th><th>ADDRESS</th><th>STATUS</th><th /></tr></thead>
              <tbody>{filteredSuppliers.map((supplier) => (
                <tr key={supplier.id}>
                  <td><div className="supplier-name-cell"><span>{supplier.name.slice(0, 1).toUpperCase()}</span><div><strong>{supplier.name}</strong><small>Supplier #{supplier.id}</small></div></div></td>
                  <td>{supplier.gstin || <span className="supplier-muted">Not provided</span>}</td>
                  <td>{supplier.phone || <span className="supplier-muted">Not provided</span>}</td>
                  <td>{supplier.address || <span className="supplier-muted">Not provided</span>}</td>
                  <td><span className={`supplier-status-pill${supplier.active ? ' active' : ''}`}>{supplier.active ? 'Active' : 'Inactive'}</span></td>
                  <td className="supplier-row-actions"><button type="button" onClick={() => editSupplier(supplier)}>Edit</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default Suppliers
