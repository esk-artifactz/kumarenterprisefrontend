import { useEffect, useState } from 'react'
import { getItems } from '../../api/client.js'
import { getCustomers } from '../../api/customerSalesApi.js'
import {
  createCustomerPayment,
  getCustomerBalances,
  getCustomerPayment,
  getCustomerPayments,
  getCustomerTransactions,
  recordCustomerEmptyReturn,
  updateCustomerTransaction,
} from '../../api/customerLedgerApi.js'
import './CustomerTransactions.css'

const emptyReturnForm = {
  item_id: '',
  transaction_date: '',
  full_box_count: '0',
  empty_box_count: '1',
}

const emptyPaymentForm = {
  amount: '',
  payment_mode: 'UPI',
  payment_date: '',
  notes: '',
}

function getRecords(result, keys) {
  if (Array.isArray(result)) return result
  for (const key of keys) {
    const value = result?.[key] ?? result?.data?.[key]
    if (Array.isArray(value)) return value
    if (value && typeof value === 'object') return [value]
  }
  if (Array.isArray(result?.data)) return result.data
  if (result?.id || result?.transaction_id || result?.balance_id || result?.payment_id) return [result]
  return []
}

function getRecord(result, key) {
  return result?.[key] ?? result?.data?.[key] ?? result?.data ?? result ?? {}
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function normalizeItem(item, index) {
  return {
    id: String(item.id ?? item.item_id ?? index),
    name: item.item_name ?? item.name ?? `Item ${index + 1}`,
    active: item.active !== false,
  }
}

function normalizeTransaction(transaction, index, items) {
  const itemId = String(transaction.item_id ?? '')
  return {
    id: String(transaction.id ?? transaction.transaction_id ?? index),
    customer_id: String(transaction.customer_id ?? ''),
    item_id: itemId,
    item_name: transaction.item_name ?? items.find((item) => item.id === itemId)?.name ?? `Item ${itemId}`,
    transaction_date: String(transaction.transaction_date ?? transaction.date ?? '').slice(0, 10),
    full_box_count: Number(transaction.full_box_count ?? 0),
    empty_box_count: Number(transaction.empty_box_count ?? 0),
  }
}

function normalizeBalance(balance, index) {
  const totalAmount = Number(balance.total_amount ?? 0)
  const paidAmount = Number(balance.paid_amount ?? 0)
  return {
    id: String(balance.id ?? balance.balance_id ?? index),
    transaction_date: String(balance.transaction_date ?? balance.date ?? '').slice(0, 10),
    total_amount: totalAmount,
    paid_amount: paidAmount,
    balance_amount: Number(balance.balance_amount ?? Math.max(totalAmount - paidAmount, 0)),
  }
}

function normalizePayment(payment, index) {
  return {
    id: String(payment.id ?? payment.payment_id ?? index),
    amount: Number(payment.amount ?? 0),
    payment_mode: payment.payment_mode ?? '',
    payment_date: String(payment.payment_date ?? payment.transaction_date ?? payment.date ?? '').slice(0, 10),
    notes: payment.notes ?? '',
  }
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(amount) || 0)
}

function CustomerTransactions({ user, token }) {
  const [customers, setCustomers] = useState([])
  const [items, setItems] = useState([])
  const [customerId, setCustomerId] = useState('')
  const [itemId, setItemId] = useState('')
  const [transactions, setTransactions] = useState([])
  const [balances, setBalances] = useState([])
  const [payments, setPayments] = useState([])
  const [returnForm, setReturnForm] = useState(emptyReturnForm)
  const [paymentForm, setPaymentForm] = useState(emptyPaymentForm)
  const [paymentModeFilter, setPaymentModeFilter] = useState('')
  const [selectedPayment, setSelectedPayment] = useState(null)
  const [isBalanceModalOpen, setIsBalanceModalOpen] = useState(false)
  const [editingTransactionId, setEditingTransactionId] = useState(null)
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [isLoadingOptions, setIsLoadingOptions] = useState(true)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [expandedSections, setExpandedSections] = useState({ transactions: true, payments: false })

  useEffect(() => {
    let isCurrent = true

    async function loadOptions() {
      try {
        const [customerResponse, itemResponse] = await Promise.all([getCustomers(token), getItems(token)])
        const [customerResult, itemResult] = await Promise.all([
          customerResponse.json().catch(() => null),
          itemResponse.json().catch(() => null),
        ])
        if (!customerResponse.ok) throw new Error(getResponseMessage(customerResult, 'Unable to load customers.'))
        if (!itemResponse.ok) throw new Error(getResponseMessage(itemResult, 'Unable to load items.'))

        const customerRows = getRecords(customerResult, ['customers'])
        const itemRows = getRecords(itemResult, ['items'])
        if (!isCurrent) return
        setCustomers(customerRows.map((customer, index) => ({
          id: String(customer.id ?? customer.customer_id ?? index),
          name: customer.name ?? '',
          phone: customer.phone ?? '',
        })))
        setItems(itemRows.map(normalizeItem).filter((item) => item.active))
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load customers and items.')
      } finally {
        if (isCurrent) setIsLoadingOptions(false)
      }
    }

    loadOptions()
    return () => { isCurrent = false }
  }, [token])

  useEffect(() => {
    let isCurrent = true

    async function loadCustomerHistory() {
      if (!customerId) {
        setTransactions([])
        setBalances([])
        setPayments([])
        setIsLoadingHistory(false)
        return
      }
      setIsLoadingHistory(true)
      setErrorMessage('')

      try {
        const transactionFilters = { customer_id: customerId, ...(itemId ? { item_id: itemId } : {}) }
        const paymentFilters = { customer_id: customerId, ...(paymentModeFilter ? { payment_mode: paymentModeFilter } : {}) }
        const [transactionResponse, balanceResponse, paymentResponse] = await Promise.all([
          getCustomerTransactions(transactionFilters, token),
          getCustomerBalances(customerId, token),
          getCustomerPayments(paymentFilters, token),
        ])
        const [transactionResult, balanceResult, paymentResult] = await Promise.all([
          transactionResponse.json().catch(() => null),
          balanceResponse.json().catch(() => null),
          paymentResponse.json().catch(() => null),
        ])
        if (!transactionResponse.ok) throw new Error(getResponseMessage(transactionResult, 'Unable to load customer transactions.'))
        if (!balanceResponse.ok) throw new Error(getResponseMessage(balanceResult, 'Unable to load customer balances.'))
        if (!paymentResponse.ok) throw new Error(getResponseMessage(paymentResult, 'Unable to load payment history.'))
        if (!isCurrent) return

        const transactionRows = getRecords(transactionResult, ['transactions', 'customer_transactions'])
        const balanceRows = getRecords(balanceResult, ['balances', 'customer_balances'])
        const paymentRows = getRecords(paymentResult, ['payments', 'customer_payments'])
        setTransactions(transactionRows.map((transaction, index) => normalizeTransaction(transaction, index, items)))
        setBalances(balanceRows.map(normalizeBalance))
        setPayments(paymentRows.map(normalizePayment))
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load customer history.')
      } finally {
        if (isCurrent) setIsLoadingHistory(false)
      }
    }

    loadCustomerHistory()
    return () => { isCurrent = false }
  }, [customerId, itemId, items, paymentModeFilter, refreshKey, token])

  const totalFullBoxes = transactions.reduce((sum, transaction) => sum + transaction.full_box_count, 0)
  const totalEmptyBoxes = transactions.reduce((sum, transaction) => sum + transaction.empty_box_count, 0)
  const outstandingBoxes = totalFullBoxes - totalEmptyBoxes
  const pendingAmount = balances.reduce((sum, balance) => sum + balance.balance_amount, 0)
  const selectedCustomer = customers.find((customer) => customer.id === customerId)
  const cylinderItems = items.filter((item) => /cylinder|lpg/i.test(item.name))
  const transactionItems = cylinderItems.length ? cylinderItems : items

  function toggleSection(section) {
    setExpandedSections({
      transactions: section === 'transactions',
      payments: section === 'payments',
    })
  }

  function fullBoxesForItem(selectedItemId) {
    return transactions
      .filter((transaction) => transaction.item_id === selectedItemId)
      .reduce((sum, transaction) => sum + transaction.full_box_count, 0)
  }

  function availableEmptyBoxes(selectedItemId, exceptId = '') {
    const sold = fullBoxesForItem(selectedItemId)
    const alreadyReturned = transactions
      .filter((transaction) => transaction.item_id === selectedItemId && transaction.id !== exceptId)
      .reduce((sum, transaction) => sum + transaction.empty_box_count, 0)
    return Math.max(sold - alreadyReturned, 0)
  }

  function openReturnModal() {
    const selectedItemId = itemId || transactionItems[0]?.id || ''
    setReturnForm({
      ...emptyReturnForm,
      item_id: selectedItemId,
      transaction_date: new Date().toISOString().slice(0, 10),
      full_box_count: String(fullBoxesForItem(selectedItemId)),
      empty_box_count: '1',
    })
    setEditingTransactionId(null)
    setIsReturnModalOpen(true)
    setErrorMessage('')
    setSuccessMessage('')
  }

  function closeReturnModal() {
    setReturnForm(emptyReturnForm)
    setEditingTransactionId(null)
    setIsReturnModalOpen(false)
  }

  async function editTransaction(transaction) {
    setErrorMessage('')
    try {
      const response = await getCustomerTransaction(transaction.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load this transaction.'))
      const record = getRecord(result, 'transaction')
      setReturnForm({
        item_id: String(record.item_id ?? transaction.item_id),
        transaction_date: String(record.transaction_date ?? transaction.transaction_date).slice(0, 10),
        full_box_count: String(record.full_box_count ?? transaction.full_box_count),
        empty_box_count: String(record.empty_box_count ?? transaction.empty_box_count),
      })
      setEditingTransactionId(transaction.id)
      setIsReturnModalOpen(true)
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load this transaction.')
    }
  }

  async function saveTransaction(event) {
    event.preventDefault()
    if (!customerId) {
      setErrorMessage('Select a customer first.')
      return
    }
    const emptyBoxes = Number(returnForm.empty_box_count) || 0
    const fullBoxes = Number(returnForm.full_box_count) || 0
    if (emptyBoxes <= 0) {
      setErrorMessage('Enter at least one empty box returned.')
      return
    }
    const maxEmptyBoxes = availableEmptyBoxes(returnForm.item_id, editingTransactionId ?? '')
    if (emptyBoxes > maxEmptyBoxes) {
      setErrorMessage(`Empty boxes returned cannot exceed the ${maxEmptyBoxes} full boxes sold and still outstanding.`)
      return
    }

    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')
    const payload = {
      customer_id: Number(customerId),
      item_id: Number(returnForm.item_id),
      transaction_date: returnForm.transaction_date,
      full_box_count: fullBoxes,
      empty_box_count: emptyBoxes,
      last_updated_by: user?.id ?? user?.user_id ?? 1,
    }

    try {
      const response = editingTransactionId
        ? await updateCustomerTransaction(editingTransactionId, payload, token)
        : await recordCustomerEmptyReturn({
          customer_id: payload.customer_id,
          item_id: payload.item_id,
          empty_box_count: payload.empty_box_count,
          ...(payload.transaction_date ? { transaction_date: payload.transaction_date } : {}),
          last_updated_by: payload.last_updated_by,
        }, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to save this transaction.'))
      closeReturnModal()
      setRefreshKey((current) => current + 1)
      setSuccessMessage(editingTransactionId ? 'Transaction updated.' : 'Empty-box return recorded.')
    } catch (error) {
      setErrorMessage(error.message || 'Unable to save this transaction.')
    } finally {
      setIsSaving(false)
    }
  }

  function openPaymentModal() {
    if (!customerId) {
      setErrorMessage('Select a customer before recording a payment.')
      return
    }
    setPaymentForm({ ...emptyPaymentForm, payment_date: new Date().toISOString().slice(0, 10) })
    setIsPaymentModalOpen(true)
    setErrorMessage('')
    setSuccessMessage('')
  }

  async function savePayment(event) {
    event.preventDefault()
    if (!customerId) {
      setErrorMessage('Select a customer first.')
      return
    }
    if ((Number(paymentForm.amount) || 0) <= 0) {
      setErrorMessage('Enter a payment amount greater than zero.')
      return
    }
    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')
    const payload = {
      customer_id: Number(customerId),
      amount: Number(paymentForm.amount),
      payment_mode: paymentForm.payment_mode,
      created_by: user?.id ?? user?.user_id ?? 1,
      ...(paymentForm.payment_date ? { payment_date: paymentForm.payment_date } : {}),
      ...(paymentForm.notes.trim() ? { notes: paymentForm.notes.trim() } : {}),
    }

    try {
      const response = await createCustomerPayment(payload, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, `Unable to record this payment (HTTP ${response.status}).`))
      setIsPaymentModalOpen(false)
      setRefreshKey((current) => current + 1)
      setSuccessMessage('Payment recorded.')
    } catch (error) {
      setErrorMessage(error.message || 'Unable to record this payment.')
    } finally {
      setIsSaving(false)
    }
  }

  async function viewPayment(payment) {
    setErrorMessage('')
    try {
      const response = await getCustomerPayment(payment.id, token)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(getResponseMessage(result, 'Unable to load payment details.'))
      setSelectedPayment(normalizePayment(getRecord(result, 'payment'), 0))
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load payment details.')
    }
  }

  return (
    <div className="customer-transactions-page">
      <div className="customer-transactions-header">
        <div><span className="customer-transactions-eyebrow">CUSTOMER ACCOUNTING</span><h1>Customer Transactions</h1><p>Track full and empty cylinders, amounts due, and customer payment history.</p></div>
      </div>

      <section className="customer-transaction-filter-card">
        <label className="customer-transaction-field"><span>Customer <i>*</i></span><select value={customerId} onChange={(event) => { setCustomerId(event.target.value); setItemId(''); setPaymentModeFilter(''); setSelectedPayment(null); setIsReturnModalOpen(false); setIsPaymentModalOpen(false); setIsBalanceModalOpen(false); setErrorMessage('') }}><option value="">Select customer to view history</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ''}</option>)}</select></label>
        <label className="customer-transaction-field"><span>Item filter</span><select value={itemId} onChange={(event) => setItemId(event.target.value)} disabled={!customerId}><option value="">All items</option>{transactionItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button className="customer-transaction-primary customer-payment-entry-button" type="button" onClick={openPaymentModal}><span aria-hidden="true">+</span> Record payment</button>
      </section>

      {errorMessage && <p className="customer-transaction-message error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="customer-transaction-message success" role="status">{successMessage}</p>}

      {customerId && (
        <>
          <div className="cylinder-summary-grid">
            <div className="cylinder-summary-card"><small>TOTAL FULL CYLINDERS</small><strong>{totalFullBoxes}</strong></div>
            <div className="cylinder-summary-card"><small>EMPTY CYLINDERS RETURNED</small><strong>{totalEmptyBoxes}</strong></div>
            <div className="cylinder-summary-card outstanding"><small>CYLINDERS WITH CUSTOMER</small><strong>{outstandingBoxes}</strong></div>
            <button className="cylinder-summary-card outstanding cylinder-summary-button" type="button" onClick={() => setIsBalanceModalOpen(true)} aria-haspopup="dialog"><small>AMOUNT PENDING</small><strong>{formatCurrency(pendingAmount)}</strong><span>View balance history</span></button>
          </div>

          <section className="customer-transaction-list-card">
            <div className="customer-transaction-section-header">
              <button type="button" className="customer-transaction-section-toggle" aria-expanded={expandedSections.transactions} onClick={() => toggleSection('transactions')}><span><strong>{selectedCustomer?.name} · Cylinder history</strong><small>{transactions.length} transaction {transactions.length === 1 ? 'entry' : 'entries'}</small></span><span className="customer-transaction-chevron" aria-hidden="true">{expandedSections.transactions ? '⌃' : '⌄'}</span></button>
              <button className="customer-transaction-primary" type="button" onClick={openReturnModal}><span aria-hidden="true">+</span> Record empty return</button>
            </div>
            {expandedSections.transactions && (isLoadingHistory ? <div className="customer-transaction-empty">Loading customer transaction history…</div> : transactions.length === 0 ? (
              <div className="customer-transaction-empty"><strong>No cylinder transactions</strong><p>Full-box sales and empty returns appear here from the API.</p></div>
            ) : (
              <div className="customer-transaction-table-wrap"><table className="customer-transaction-table"><thead><tr><th>DATE</th><th>ITEM</th><th>FULL BOXES</th><th>EMPTY BOXES</th><th /></tr></thead><tbody>{transactions.map((transaction) => <tr key={transaction.id}><td>{transaction.transaction_date}</td><td>{transaction.item_name || items.find((item) => item.id === transaction.item_id)?.name || `Item ${transaction.item_id}`}</td><td>{transaction.full_box_count}</td><td>{transaction.empty_box_count}</td><td className="customer-transaction-row-actions"><button type="button" onClick={() => editTransaction(transaction)}>Edit</button></td></tr>)}</tbody></table></div>
            ))}
          </section>

          <section className="customer-transaction-list-card">
            <div className="customer-transaction-section-header">
              <button type="button" className="customer-transaction-section-toggle" aria-expanded={expandedSections.payments} onClick={() => toggleSection('payments')}><span><strong>Payment history</strong><small>{payments.length} payment {payments.length === 1 ? 'entry' : 'entries'}</small></span><span className="customer-transaction-chevron" aria-hidden="true">{expandedSections.payments ? '⌃' : '⌄'}</span></button>
              <div className="customer-transaction-payment-actions"><select value={paymentModeFilter} onChange={(event) => setPaymentModeFilter(event.target.value)} aria-label="Filter payments by mode"><option value="">All methods</option><option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Bank">Bank</option><option value="Card">Card</option></select></div>
            </div>
            {expandedSections.payments && (isLoadingHistory ? <div className="customer-transaction-empty">Loading payment history…</div> : payments.length === 0 ? (
              <div className="customer-transaction-empty"><strong>No payments recorded</strong><p>Record a Cash, UPI, Bank, or Card payment for this customer.</p></div>
            ) : (
              <div className="customer-transaction-table-wrap"><table className="customer-transaction-table"><thead><tr><th>DATE</th><th>AMOUNT</th><th>METHOD</th><th>NOTES</th><th /></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{payment.payment_date}</td><td>{formatCurrency(payment.amount)}</td><td>{payment.payment_mode || '—'}</td><td>{payment.notes || '—'}</td><td className="customer-transaction-row-actions"><button type="button" onClick={() => viewPayment(payment)}>View</button></td></tr>)}</tbody></table></div>
            ))}
          </section>
        </>
      )}
      {!customerId && !isLoadingOptions && <p className="customer-transaction-hint">Select a customer to view cylinder and payment history.</p>}

      {isBalanceModalOpen && (
        <div className="customer-transaction-modal-backdrop">
          <section className="customer-transaction-form-card customer-transaction-modal customer-balance-history-modal" role="dialog" aria-modal="true" aria-labelledby="balance-history-title">
            <div className="customer-transaction-form-heading"><div><span className="customer-transactions-eyebrow">CUSTOMER BALANCE</span><h2 id="balance-history-title">{selectedCustomer?.name} · Balance history</h2><p>Pending total: {formatCurrency(pendingAmount)}</p></div><button className="customer-transaction-close" type="button" onClick={() => setIsBalanceModalOpen(false)} aria-label="Close balance history">×</button></div>
            {balances.length === 0 ? <div className="customer-transaction-empty"><strong>No balance history</strong><p>No amount is currently recorded for this customer.</p></div> : <div className="customer-transaction-table-wrap"><table className="customer-transaction-table"><thead><tr><th>DATE</th><th>TOTAL AMOUNT</th><th>PAID</th><th>PENDING</th></tr></thead><tbody>{balances.map((balance) => <tr key={balance.id}><td>{balance.transaction_date}</td><td>{formatCurrency(balance.total_amount)}</td><td>{formatCurrency(balance.paid_amount)}</td><td>{formatCurrency(balance.balance_amount)}</td></tr>)}</tbody></table></div>}
          </section>
        </div>
      )}

      {isReturnModalOpen && (
        <div className="customer-transaction-modal-backdrop">
          <section className="customer-transaction-form-card customer-transaction-modal" role="dialog" aria-modal="true" aria-labelledby="return-modal-title">
            <div className="customer-transaction-form-heading"><div><span className="customer-transactions-eyebrow">EMPTY RETURN</span><h2 id="return-modal-title">{editingTransactionId ? 'Update transaction' : 'Record empty cylinders'}</h2></div><button className="customer-transaction-close" type="button" onClick={closeReturnModal} aria-label="Close empty return form">×</button></div>
            <form className="customer-transaction-form" onSubmit={saveTransaction}>
              <label className="customer-transaction-field"><span>Item <i>*</i></span><select value={returnForm.item_id} onChange={(event) => { const nextItemId = event.target.value; setReturnForm((current) => ({ ...current, item_id: nextItemId, full_box_count: String(fullBoxesForItem(nextItemId)) })) }} required disabled={Boolean(editingTransactionId)}><option value="">Select item</option>{transactionItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="customer-transaction-field"><span>Transaction date <i>*</i></span><input type="date" value={returnForm.transaction_date} onChange={(event) => setReturnForm((current) => ({ ...current, transaction_date: event.target.value }))} required /></label>
              <label className="customer-transaction-field"><span>Full boxes sold (view only)</span><input type="number" value={returnForm.full_box_count} readOnly /></label>
              <label className="customer-transaction-field"><span>Empty boxes returned <i>*</i></span><input type="number" min="1" max={availableEmptyBoxes(returnForm.item_id, editingTransactionId ?? '')} step="1" value={returnForm.empty_box_count} onChange={(event) => setReturnForm((current) => ({ ...current, empty_box_count: event.target.value }))} required /></label>
              <p className="customer-transaction-field-wide customer-transaction-hint">Outstanding boxes available to return: {availableEmptyBoxes(returnForm.item_id, editingTransactionId ?? '')}</p>
              <div className="customer-transaction-form-actions customer-transaction-field-wide"><button className="customer-transaction-primary" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingTransactionId ? 'Save changes' : 'Record empty return'}</button><button className="customer-transaction-secondary" type="button" onClick={closeReturnModal}>Cancel</button></div>
            </form>
          </section>
        </div>
      )}

      {isPaymentModalOpen && (
        <div className="customer-transaction-modal-backdrop">
          <section className="customer-transaction-form-card customer-transaction-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
            <div className="customer-transaction-form-heading"><div><span className="customer-transactions-eyebrow">CUSTOMER PAYMENT</span><h2 id="payment-modal-title">Record payment</h2></div><button className="customer-transaction-close" type="button" onClick={() => setIsPaymentModalOpen(false)} aria-label="Close payment form">×</button></div>
            <form className="customer-transaction-form" onSubmit={savePayment}>
              <label className="customer-transaction-field"><span>Payment amount <i>*</i></span><input type="number" min="0.01" step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))} required /></label>
              <label className="customer-transaction-field"><span>Payment method <i>*</i></span><select value={paymentForm.payment_mode} onChange={(event) => setPaymentForm((current) => ({ ...current, payment_mode: event.target.value }))} required><option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Bank">Bank</option><option value="Card">Card</option></select></label>
              <label className="customer-transaction-field"><span>Payment date</span><input type="date" value={paymentForm.payment_date} onChange={(event) => setPaymentForm((current) => ({ ...current, payment_date: event.target.value }))} /></label>
              <label className="customer-transaction-field customer-transaction-field-wide"><span>Notes</span><input value={paymentForm.notes} onChange={(event) => setPaymentForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Optional reference or note" maxLength={240} /></label>
              <div className="customer-transaction-form-actions customer-transaction-field-wide"><button className="customer-transaction-primary" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save payment'}</button><button className="customer-transaction-secondary" type="button" onClick={() => setIsPaymentModalOpen(false)}>Cancel</button></div>
            </form>
          </section>
        </div>
      )}

      {selectedPayment && (
        <div className="customer-transaction-modal-backdrop">
          <section className="customer-transaction-form-card customer-payment-detail customer-transaction-modal" role="dialog" aria-modal="true" aria-labelledby="payment-detail-title">
            <div><h2 id="payment-detail-title">Payment details</h2><p>{selectedPayment.payment_date} · {selectedPayment.payment_mode}</p></div><strong>{formatCurrency(selectedPayment.amount)}</strong><p>{selectedPayment.notes || 'No notes'}</p><button className="customer-transaction-secondary" type="button" onClick={() => setSelectedPayment(null)}>Close</button>
          </section>
        </div>
      )}
    </div>
  )
}

export default CustomerTransactions
