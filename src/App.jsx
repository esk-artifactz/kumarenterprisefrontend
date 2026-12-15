import { useEffect, useState } from 'react'
import { UnitConfigurationProvider } from './context/UnitConfigurationProvider.jsx'
import Landing from './components/Landing.jsx'
import Login from './components/Login/Login.jsx'

const companyName = 'Kumaran Enterprise'
const authSessionKey = 'kumaran-enterprise-auth-session'
const authSessionDuration = 12 * 60 * 60 * 1000

function readAuthSession() {
  if (typeof window === 'undefined') return null

  try {
    const session = JSON.parse(window.localStorage.getItem(authSessionKey) ?? 'null')

    if (
      !Number.isFinite(session?.expiresAt) ||
      session.expiresAt <= Date.now() ||
      typeof session.user?.role !== 'string' ||
      !session.user.role.trim()
    ) {
      window.localStorage.removeItem(authSessionKey)
      return null
    }

    return session
  } catch {
    return null
  }
}

function clearStoredSession() {
  try {
    window.localStorage.removeItem(authSessionKey)
  } catch {
    return
  }
}

function App() {
  const [authSession, setAuthSession] = useState(readAuthSession)

  useEffect(() => {
    if (!authSession) return undefined

    const timeout = window.setTimeout(() => {
      clearStoredSession()
      setAuthSession(null)
    }, Math.max(authSession.expiresAt - Date.now(), 0))

    return () => window.clearTimeout(timeout)
  }, [authSession])

  function handleLogin(result) {
    const responseUser = result?.user ?? result?.data?.user ?? result?.data ?? null
    const roleValue = responseUser?.role ?? responseUser?.user_role ?? result?.role ?? result?.data?.role
    const responseRoles = Array.isArray(responseUser?.roles)
      ? responseUser.roles.map((role) => typeof role === 'string' ? role : role?.name)
      : []
    const roles = [...new Set([
      ...responseRoles,
      typeof roleValue === 'string' ? roleValue : roleValue?.name,
    ].filter((role) => typeof role === 'string' && role.trim()).map((role) => role.trim().toLowerCase()))]
    const session = {
      expiresAt: Date.now() + authSessionDuration,
      user: responseUser
        ? {
          id: responseUser.id ?? responseUser.user_id,
          role: roles[0] ?? '',
          roles,
          username: responseUser.username,
        }
        : null,
      token: result?.access_token ?? result?.token ?? result?.data?.access_token ?? result?.data?.token ?? null,
    }

    try {
      window.localStorage.setItem(authSessionKey, JSON.stringify(session))
    } catch {
      setAuthSession(session)
      return
    }

    setAuthSession(session)
  }

  function handleLogout() {
    clearStoredSession()
    setAuthSession(null)
  }

  return (
    <UnitConfigurationProvider key={companyName} companyName={companyName}>
      {authSession ? (
        <Landing
          companyName={companyName}
          user={authSession.user}
          token={authSession.token}
          onLogout={handleLogout}
        />
      ) : (
        <Login companyName={companyName} onLogin={handleLogin} />
      )}
    </UnitConfigurationProvider>
  )
}

export default App
