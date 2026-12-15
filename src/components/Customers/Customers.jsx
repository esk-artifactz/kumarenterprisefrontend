import { useEffect, useMemo, useState } from 'react'
import { createCustomer, deleteCustomer, getCustomer, getCustomers } from '../../api/customerSalesApi.js'
import './Customers.css'

const emptyCustomer = { name: '', phone: '', email: '', gstin: '', address: '' }

function getRecords(result) {
  const records = Array.isArray(result) ? result : result?.customers ?? result?.data?.customers ?? result?.data
  return Array.isArray(records) ? records : null
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function normalizeCustomer(customer, fallbackId) {
  return {
    id: String(customer.id ?? customer.customer_id ?? fallbackId),
    name: customer.name ?? '',
    phone: customer.phone ?? '',
    email: customer.email ?? '',
    gstin: customer.gstin ?? '',
    address: customer.address ?? '',
  }
}

function Customers({ user, token, onNavigate }) {
  const [customers, setCustomers] = useState([])
  const [form, setForm] = useState(emptyCustomer)
  const [search, setSearch] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState(null)

  useEffect(() => {
    let isCurrent = true

    async function loadCustomers() {
      try {
        const response = await getCustomers(token)
        const result = await response.json().catch(() => null)
        if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load customers.'))

        const records = getRecords(result)
        if (!records) throw new Error('The customer service returned an unexpected response.')
        if (isCurrent) setCustomers(records.map((customer, index) => normalizeCustomer(customer, index)))
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load customers.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadCustomers()
    return () => { isCurrent = false }
  }, [token])

  const filteredCustomers = useMemo(() => customers.filter((customer) =>
    [customer.name, customer.phone, customer.gstin]
      .some((value) => value?.toLowerCase().includes(search.toLowerCase())),
  ), [customers, search])

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: name === 'gstin' ? value.toUpperCase() : value }))
  }

  function closeForm() {
    setForm(emptyCustomer)
    setIsFormOpen(false)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      gstin: form.gstin.trim() || null,
      address: form.address.trim() || null,
      last_updated_by: user?.id ?? user?.user_id ?? 1,
    }

    try {
      const response = await createCustomer(payload, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to save this customer.'))

      const saved = result?.customer ?? result?.data?.customer ?? result?.data ?? result ?? {}
      const customer = normalizeCustomer({ ...payload, ...saved }, saved.id ?? saved.customer_id ?? Date.now())
      setCustomers((current) => [customer, ...current.filter((item) => item.id !== customer.id)])
      setSuccessMessage(`${customer.name} was saved.`)
      closeForm()
    } catch (error) {
      setErrorMessage(error.message || 'Unable to save this customer.')
    } finally {
      setIsSaving(false)
    }
  }

  async function viewCustomer(customer) {
    setErrorMessage('')

    try {
      const response = await getCustomer(customer.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load customer details.'))
      const record = result?.customer ?? result?.data?.customer ?? result?.data ?? result
      setSelectedCustomer(normalizeCustomer(record, customer.id))
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load customer details.')
    }
  }

  async function removeCustomer(customer) {
    if (!window.confirm(`Delete ${customer.name}?`)) return
    setErrorMessage('')

    try {
      const response = await deleteCustomer(customer.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to delete this customer.'))
      setCustomers((current) => current.filter((item) => item.id !== customer.id))
      setSelectedCustomer(null)
      setSuccessMessage(`${customer.name} was deleted.`)
    } catch (error) {
      setErrorMessage(error.message || 'Unable to delete this customer.')
    }
  }

  return (
    <div className="customers-page">
      <div className="customers-page-header">
        <div><span className="customers-eyebrow">SALES</span><h1>Customers</h1><p>Keep customer contact and GST details ready for sales.</p></div>
        <button className="customer-primary-button" type="button" onClick={() => { closeForm(); setIsFormOpen(true) }} disabled={isLoading}>
          <span aria-hidden="true">+</span> Add customer
        </button>
      </div>

      <div className="customer-summary-card"><span className="customer-summary-icon">C</span><span><small>CUSTOMERS</small><strong>{customers.length}</strong></span></div>
      {errorMessage && <p className="customer-feedback error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="customer-feedback success" role="status">{successMessage}</p>}

      {isFormOpen && (
        <section className="customer-form-card">
          <div className="customer-form-heading"><div><span className="customers-eyebrow">CUSTOMER DETAILS</span><h2>Add a customer</h2></div><button className="customer-close-button" type="button" onClick={closeForm} aria-label="Close customer form">×</button></div>
          <form className="customer-form" onSubmit={handleSubmit}>
            <label className="customer-field customer-field-wide"><span>Customer name <i>*</i></span><input name="name" value={form.name} onChange={updateField} placeholder="e.g. Ravi Stores" maxLength={100} required /></label>
            <label className="customer-field"><span>Phone number <small>Optional</small></span><input name="phone" type="tel" value={form.phone} onChange={updateField} placeholder="Phone number" maxLength={20} /></label>
            <label className="customer-field"><span>Email address <small>Optional</small></span><input name="email" type="email" value={form.email} onChange={updateField} placeholder="name@example.com" maxLength={120} /></label>
            <label className="customer-field customer-field-wide"><span>GSTIN <small>Optional</small></span><input name="gstin" value={form.gstin} onChange={updateField} placeholder="15-character GSTIN" maxLength={15} pattern="[0-9A-Z]{15}" title="Enter a 15-character GSTIN or leave blank" /></label>
            <label className="customer-field customer-field-wide"><span>Address <small>Optional</small></span><textarea name="address" value={form.address} onChange={updateField} placeholder="Street, building, area" rows="2" maxLength={240} /></label>
            <div className="customer-form-actions customer-field-wide"><button className="customer-primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save customer'}</button><button className="customer-secondary-button" type="button" onClick={closeForm}>Cancel</button></div>
          </form>
        </section>
      )}

      {selectedCustomer && (
        <section className="customer-details-card">
          <div className="customer-list-header"><div><h2>{selectedCustomer.name}</h2><p>Customer details</p></div><div className="customer-detail-actions"><button className="customer-primary-button" type="button" onClick={() => onNavigate('sales')}>Create sale</button><button className="customer-secondary-button" type="button" onClick={() => setSelectedCustomer(null)}>Close</button></div></div>
          <div className="customer-details-grid"><span>Phone<strong>{selectedCustomer.phone || 'Not provided'}</strong></span><span>Email<strong>{selectedCustomer.email || 'Not provided'}</strong></span><span>GSTIN<strong>{selectedCustomer.gstin || 'Not provided'}</strong></span><span>Address<strong>{selectedCustomer.address || 'Not provided'}</strong></span></div>
        </section>
      )}

      <section className="customer-list-card">
        <div className="customer-list-header"><div><h2>Customer directory</h2><p>{isLoading ? 'Loading customers…' : `${customers.length} saved ${customers.length === 1 ? 'customer' : 'customers'}`}</p></div><label className="customer-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers" aria-label="Search customers" /></label></div>
        {!isLoading && filteredCustomers.length === 0 ? (
          <div className="customer-empty-state"><span className="customer-empty-icon" aria-hidden="true">C</span><strong>{search ? 'No matching customers' : 'No customers added yet'}</strong><p>{search ? 'Try another name, phone number, or GSTIN.' : 'Add your first customer to make them available for sales.'}</p>{!search && <button type="button" onClick={() => setIsFormOpen(true)}>Add your first customer</button>}</div>
        ) : !isLoading && (
          <div className="customer-table-wrap"><table className="customer-table"><thead><tr><th>CUSTOMER</th><th>GSTIN</th><th>PHONE</th><th>EMAIL</th><th /></tr></thead><tbody>{filteredCustomers.map((customer) => (
            <tr key={customer.id}><td><div className="customer-name-cell"><span>{customer.name.slice(0, 1).toUpperCase()}</span><div><strong>{customer.name}</strong><small>Customer #{customer.id}</small></div></div></td><td>{customer.gstin || <span className="customer-muted">Not provided</span>}</td><td>{customer.phone || <span className="customer-muted">Not provided</span>}</td><td>{customer.email || <span className="customer-muted">Not provided</span>}</td><td className="customer-row-actions"><button type="button" onClick={() => viewCustomer(customer)}>View</button><button type="button" onClick={() => removeCustomer(customer)}>Delete</button></td></tr>
          ))}</tbody></table></div>
        )}
      </section>
    </div>
  )
}

export default Customers
