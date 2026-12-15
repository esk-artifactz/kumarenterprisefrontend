const customersEndpoint = '/api/customers'
const salesEndpoint = '/api/sales'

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

export function getCustomers(token) {
  return fetch(customersEndpoint, { headers: requestHeaders(token) })
}

export function getCustomer(id, token) {
  return fetch(`${customersEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createCustomer(customer, token) {
  return requestJson(customersEndpoint, 'POST', customer, token)
}

export function deleteCustomer(id, token) {
  return fetch(`${customersEndpoint}/${id}`, { method: 'DELETE', headers: requestHeaders(token) })
}

function buildDateQuery(dateRange = {}) {
  const params = new URLSearchParams()
  if (dateRange.from_date) params.set('from_date', dateRange.from_date)
  if (dateRange.to_date) params.set('to_date', dateRange.to_date)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export function getSales(token, dateRange) {
  return fetch(`${salesEndpoint}${buildDateQuery(dateRange)}`, { headers: requestHeaders(token) })
}

export function getSale(id, token) {
  return fetch(`${salesEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createSale(sale, token) {
  return requestJson(salesEndpoint, 'POST', sale, token)
}

export function deleteSale(id, token) {
  return fetch(`${salesEndpoint}/${id}`, { method: 'DELETE', headers: requestHeaders(token) })
}
