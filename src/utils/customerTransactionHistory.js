function storageKey(companyName) {
  const companyKey = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return `business-workspace:${companyKey}:customer-transactions`
}

function legacyStorageKey(companyName) {
  const companyKey = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return `business-workspace:${companyKey}:customer-cylinder-transactions`
}

export function readCustomerTransactionHistory(companyName) {
  if (typeof window === 'undefined') return []

  try {
    const currentHistory = window.localStorage.getItem(storageKey(companyName))
    const history = JSON.parse(currentHistory ?? window.localStorage.getItem(legacyStorageKey(companyName)) ?? '[]')
    if (!Array.isArray(history)) return []
    if (!currentHistory && history.length) writeCustomerTransactionHistory(companyName, history)
    return history
  } catch {
    return []
  }
}

export function writeCustomerTransactionHistory(companyName, history) {
  try {
    window.localStorage.setItem(storageKey(companyName), JSON.stringify(history))
    return true
  } catch {
    return false
  }
}

export function appendCustomerTransactionHistory(companyName, entries) {
  const current = readCustomerTransactionHistory(companyName)
  const knownIds = new Set(current.map((entry) => entry.id))
  const additions = entries.filter((entry) => !knownIds.has(entry.id))
  const updated = [...additions, ...current]
  writeCustomerTransactionHistory(companyName, updated)
  return updated
}

export function removeCustomerSaleHistory(companyName, saleId) {
  const id = String(saleId)
  const prefix = `sale-${id}-`
  const updated = readCustomerTransactionHistory(companyName).filter((entry) =>
    entry.source !== 'sale' || (String(entry.saleId ?? '') !== id && !String(entry.id).startsWith(prefix)),
  )
  writeCustomerTransactionHistory(companyName, updated)
  return updated
}
