import { useEffect, useMemo, useState } from 'react'
import { getItems } from '../../api/client.js'
import { getCustomers } from '../../api/customerSalesApi.js'
import { getCustomerTransactions } from '../../api/customerLedgerApi.js'
import { getTodayDateIST, toDateInputIST } from '../../utils/dateUtils.js'
import './Overview.css'

function getRecords(result, keys) {
  if (Array.isArray(result)) return result
  for (const key of keys) {
    const value = result?.[key] ?? result?.data?.[key]
    if (Array.isArray(value)) return value
  }
  if (Array.isArray(result?.data)) return result.data
  return null
}

function getResponseMessage(result, fallback) {
  return result?.detail ?? result?.message ?? result?.error ?? fallback
}

function Overview({ token }) {
  const today = getTodayDateIST()
  const [customers, setCustomers] = useState([])
  const [items, setItems] = useState([])
  const [transactions, setTransactions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [apiStatus, setApiStatus] = useState('checking')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let isCurrent = true

    async function loadOverview() {
      setIsLoading(true)
      setErrorMessage('')

      try {
        const responses = await Promise.all([
          getCustomers(token),
          getItems(token),
          getCustomerTransactions({}, token),
        ])
        const results = await Promise.all(responses.map((response) => response.json().catch(() => null)))
        const [customerResponse, itemResponse, transactionResponse] = responses
        const [customerResult, itemResult, transactionResult] = results

        const records = [
          [customerResponse, customerResult, 'customers', ['customers']],
          [itemResponse, itemResult, 'items', ['items']],
          [transactionResponse, transactionResult, 'transactions', ['transactions', 'customer_transactions']],
        ]
        const failed = records.find(([response]) => !response.ok)
        if (failed) throw new Error(getResponseMessage(failed[1], `Unable to load ${failed[2]}.`))

        const loadedCustomers = getRecords(customerResult, ['customers'])
        const loadedItems = getRecords(itemResult, ['items'])
        const loadedTransactions = getRecords(transactionResult, ['transactions', 'customer_transactions'])
        if (!loadedCustomers || !loadedItems || !loadedTransactions) {
          throw new Error('The dashboard services returned an unexpected response.')
        }
        if (!isCurrent) return

        setCustomers(loadedCustomers)
        setItems(loadedItems)
        setTransactions(loadedTransactions)
        setApiStatus('connected')
      } catch (error) {
        if (isCurrent) {
          setApiStatus('unavailable')
          setErrorMessage(error.message || 'Unable to load dashboard data.')
        }
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadOverview()
    return () => { isCurrent = false }
  }, [token])

  const activeItems = items.filter((item) => item.active !== false)
  const outOfStockCount = activeItems.filter((item) => Number(item.stock ?? item.current_stock ?? 0) <= 0).length
  const itemNames = useMemo(() => new Map(items.map((item) => [String(item.id ?? item.item_id), item.item_name ?? item.name ?? 'Item'])), [items])
  const todayByItem = useMemo(() => {
    const totals = new Map()
    for (const transaction of transactions) {
      const transactionDate = toDateInputIST(transaction.transaction_date ?? transaction.date)
      if (transactionDate !== today) continue

      const itemId = String(transaction.item_id ?? '')
      const fullBoxes = Number(transaction.full_box_count ?? 0)
      const emptyBoxes = Number(transaction.empty_box_count ?? 0)
      const current = totals.get(itemId) ?? {
        itemId,
        name: transaction.item_name ?? itemNames.get(itemId) ?? `Item ${itemId}`,
        fullBoxes: 0,
        emptyBoxes: 0,
      }
      current.fullBoxes += fullBoxes
      current.emptyBoxes += emptyBoxes
      totals.set(itemId, current)
    }
    return [...totals.values()].sort((left, right) => left.name.localeCompare(right.name))
  }, [itemNames, today, transactions])

  const totalFullBoxes = todayByItem.reduce((sum, item) => sum + item.fullBoxes, 0)
  const totalEmptyBoxes = todayByItem.reduce((sum, item) => sum + item.emptyBoxes, 0)
  const statusLabel = apiStatus === 'checking' ? 'Checking connection' : apiStatus === 'connected' ? 'Connected' : 'Unavailable'

  return (
    <div className="overview-page">
      <div className="overview-header">
        <div><span className="overview-eyebrow">WORKSPACE SUMMARY</span><h1>Overview</h1><p>Business status and today’s cylinder activity.</p></div>
        <span className={`overview-status-pill ${apiStatus}`}><i aria-hidden="true" />{statusLabel}</span>
      </div>

      {errorMessage && <p className="overview-message" role="alert">{errorMessage}</p>}

      <div className="overview-metrics-grid">
        <article className="overview-metric-card"><small>TOTAL CUSTOMERS</small><strong>{isLoading ? '—' : customers.length}</strong><span>Customer records</span></article>
        <article className={`overview-metric-card${outOfStockCount ? ' warning' : ''}`}><small>INVENTORY STATUS</small><strong>{isLoading ? '—' : outOfStockCount ? `${outOfStockCount} out` : 'In stock'}</strong><span>{isLoading ? 'Checking items' : `${activeItems.length} active items`}</span></article>
        <article className="overview-metric-card"><small>TODAY FULL CYLINDERS</small><strong>{isLoading ? '—' : totalFullBoxes}</strong><span>{today}</span></article>
        <article className="overview-metric-card"><small>TODAY EMPTY RETURNS</small><strong>{isLoading ? '—' : totalEmptyBoxes}</strong><span>{today}</span></article>
      </div>

      <div className="overview-activity-grid">
        <section className="overview-activity-card">
          <div className="overview-activity-heading"><div><h2>Today’s cylinders sold</h2><p>Full boxes grouped by item</p></div><strong>{totalFullBoxes}</strong></div>
          {isLoading ? <div className="overview-empty-state">Loading today’s activity…</div> : todayByItem.filter((item) => item.fullBoxes > 0).length === 0 ? (
            <div className="overview-empty-state">No cylinders sold today.</div>
          ) : (
            <div className="overview-table-wrap"><table className="overview-table"><thead><tr><th>ITEM</th><th>FULL BOXES</th></tr></thead><tbody>{todayByItem.filter((item) => item.fullBoxes > 0).map((item) => <tr key={item.itemId}><td>{item.name}</td><td>{item.fullBoxes}</td></tr>)}</tbody></table></div>
          )}
        </section>

        <section className="overview-activity-card">
          <div className="overview-activity-heading"><div><h2>Today’s empty returns</h2><p>Empty boxes grouped by item</p></div><strong>{totalEmptyBoxes}</strong></div>
          {isLoading ? <div className="overview-empty-state">Loading today’s activity…</div> : todayByItem.filter((item) => item.emptyBoxes > 0).length === 0 ? (
            <div className="overview-empty-state">No empty cylinders returned today.</div>
          ) : (
            <div className="overview-table-wrap"><table className="overview-table"><thead><tr><th>ITEM</th><th>EMPTY BOXES</th></tr></thead><tbody>{todayByItem.filter((item) => item.emptyBoxes > 0).map((item) => <tr key={item.itemId}><td>{item.name}</td><td>{item.emptyBoxes}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    </div>
  )
}

export default Overview
