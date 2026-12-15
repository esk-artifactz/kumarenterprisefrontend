import { createContext, useContext } from 'react'

export const UnitConfigurationContext = createContext(null)

export function useUnitConfiguration() {
  const context = useContext(UnitConfigurationContext)

  if (!context) {
    throw new Error('useUnitConfiguration must be used within UnitConfigurationProvider')
  }

  return context
}
