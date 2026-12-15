const apiBaseUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
const customersEndpoint = import.meta.env.DEV ? '/api/customers' : `${apiBaseUrl}/api/customers`
const salesEndpoint = import.meta.env.DEV ? '/api/sales' : `${apiBaseUrl}/api/sales`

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

export function getSales(token) {
  return fetch(salesEndpoint, { headers: requestHeaders(token) })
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
