const apiBaseUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
const transactionsEndpoint = import.meta.env.DEV ? '/api/customer-transactions' : `${apiBaseUrl}/api/customer-transactions`
const balancesEndpoint = import.meta.env.DEV ? '/api/customer-balances' : `${apiBaseUrl}/api/customer-balances`
const paymentsEndpoint = import.meta.env.DEV ? '/api/customer-payments' : `${apiBaseUrl}/api/customer-payments`

function requestHeaders(token, includesJson = false) {
  const headers = includesJson ? { 'Content-Type': 'application/json' } : {}
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

function requestJson(url, method, data, token) {
  return fetch(url, {
    method,
    headers: requestHeaders(token, true),
    body: JSON.stringify(data),
  })
}

function buildQuery(filters = {}) {
  const params = new URLSearchParams()
  if (filters.customer_id) params.set('customer_id', filters.customer_id)
  if (filters.item_id) params.set('item_id', filters.item_id)
  if (filters.payment_mode) params.set('payment_mode', filters.payment_mode)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export function getCustomerTransactions(filters, token) {
  return fetch(`${transactionsEndpoint}${buildQuery(filters)}`, { headers: requestHeaders(token) })
}

export function getCustomerTransaction(id, token) {
  return fetch(`${transactionsEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createCustomerTransaction(transaction, token) {
  return requestJson(transactionsEndpoint, 'POST', transaction, token)
}

export function recordCustomerEmptyReturn(transaction, token) {
  return requestJson(`${transactionsEndpoint}/empty-return`, 'POST', transaction, token)
}

export function updateCustomerTransaction(id, transaction, token) {
  return requestJson(`${transactionsEndpoint}/${id}`, 'PUT', transaction, token)
}

export function getCustomerBalances(customerId, token) {
  const query = new URLSearchParams({ customer_id: String(customerId) })
  return fetch(`${balancesEndpoint}?${query}`, { headers: requestHeaders(token) })
}

export function getCustomerBalance(id, token) {
  return fetch(`${balancesEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createCustomerBalance(balance, token) {
  return requestJson(balancesEndpoint, 'POST', balance, token)
}

export function updateCustomerBalance(id, balance, token) {
  return requestJson(`${balancesEndpoint}/${id}`, 'PUT', balance, token)
}

export function getCustomerPayments(filters, token) {
  return fetch(`${paymentsEndpoint}${buildQuery(filters)}`, { headers: requestHeaders(token) })
}

export function getCustomerPayment(id, token) {
  return fetch(`${paymentsEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createCustomerPayment(payment, token) {
  return requestJson(paymentsEndpoint, 'POST', payment, token)
}
