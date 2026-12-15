import { useEffect, useMemo, useState } from 'react'
import { UnitConfigurationContext } from './UnitConfigurationContext.jsx'

function createDefaultConfiguration() {
  return { units: [] }
}

function getStorageKey(companyName) {
  const companyKey = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return `business-workspace:${companyKey}:unit-configuration`
}

function loadConfiguration(storageKey) {
  if (typeof window === 'undefined') return createDefaultConfiguration()

  try {
    const savedConfiguration = window.localStorage.getItem(storageKey)
    const parsedConfiguration = savedConfiguration ? JSON.parse(savedConfiguration) : null

    if (!parsedConfiguration || !Array.isArray(parsedConfiguration.units)) {
      return createDefaultConfiguration()
    }

    return {
      units: parsedConfiguration.units
        .filter((unit) => typeof unit.id === 'string' && typeof unit.name === 'string')
        .map(({ id, name }) => ({ id, name })),
    }
  } catch {
    return createDefaultConfiguration()
  }
}

export function UnitConfigurationProvider({ companyName, children }) {
  const storageKey = getStorageKey(companyName)
  const [configuration, setConfiguration] = useState(() => loadConfiguration(storageKey))

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(configuration))
    } catch {
      return
    }
  }, [configuration, storageKey])

  const contextValue = useMemo(
    () => ({ configuration, setConfiguration }),
    [configuration],
  )

  return (
    <UnitConfigurationContext.Provider value={contextValue}>
      {children}
    </UnitConfigurationContext.Provider>
  )
}
