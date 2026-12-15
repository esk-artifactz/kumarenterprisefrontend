const suppliersEndpoint = '/api/suppliers'
const purchasesEndpoint = '/api/purchases'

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

export function getSuppliers(token) {
  return fetch(suppliersEndpoint, { headers: requestHeaders(token) })
}

export function createSupplier(supplier, token) {
  return requestJson(suppliersEndpoint, 'POST', supplier, token)
}

export function updateSupplier(id, supplier, token) {
  return requestJson(`${suppliersEndpoint}/${id}`, 'PUT', supplier, token)
}

export function getPurchases(token, dateRange = {}) {
  const params = new URLSearchParams()
  if (dateRange.from_date) params.set('from_date', dateRange.from_date)
  if (dateRange.to_date) params.set('to_date', dateRange.to_date)
  const query = params.toString()
  return fetch(`${purchasesEndpoint}${query ? `?${query}` : ''}`, { headers: requestHeaders(token) })
}

export function getPurchase(id, token) {
  return fetch(`${purchasesEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createPurchase(purchase, token) {
  return requestJson(purchasesEndpoint, 'POST', purchase, token)
}

export function updatePurchase(id, purchase, token) {
  return requestJson(`${purchasesEndpoint}/${id}`, 'PUT', purchase, token)
}

export function deletePurchase(id, token) {
  return fetch(`${purchasesEndpoint}/${id}`, {
    method: 'DELETE',
    headers: requestHeaders(token),
  })
}
