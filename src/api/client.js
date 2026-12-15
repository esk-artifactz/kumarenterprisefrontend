const apiBaseUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
const loginEndpoint = import.meta.env.DEV ? '/api/users/login' : `${apiBaseUrl}/api/users/login`
const configurationEndpoint = import.meta.env.DEV ? '/api/configuration' : `${apiBaseUrl}/api/configuration`
const itemsEndpoint = import.meta.env.DEV ? '/api/items' : `${apiBaseUrl}/api/items`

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

export function login(username, password) {
  return requestJson(loginEndpoint, 'POST', { username, password })
}

export function getUnitConfigurations(token) {
  return fetch(configurationEndpoint, { headers: requestHeaders(token) })
}

export function createUnitConfiguration(configuration, token) {
  return requestJson(configurationEndpoint, 'POST', configuration, token)
}

export function updateUnitConfiguration(id, configuration, token) {
  return requestJson(`${configurationEndpoint}/${id}`, 'PUT', configuration, token)
}

export function getItems(token) {
  return fetch(itemsEndpoint, { headers: requestHeaders(token) })
}

export function getItem(id, token) {
  return fetch(`${itemsEndpoint}/${id}`, { headers: requestHeaders(token) })
}

export function createItem(item, token) {
  return requestJson(itemsEndpoint, 'POST', item, token)
}

export function updateItem(id, item, token) {
  return requestJson(`${itemsEndpoint}/${id}`, 'PUT', item, token)
}
