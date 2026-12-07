import { useCallback, useEffect, useMemo, useState } from 'react'
import { logout, restoreSession } from '../services/authService.js'
import { AuthContext } from './AuthContext.js'

const signedOut = { status: 'unauthenticated', user: null }

// Holds who is signed in. The session itself is an HttpOnly cookie that only the browser
// and the server see, so nothing about it is kept here or in browser storage.
export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ status: 'loading', user: null })
  const [notice, setNotice] = useState('')

  // On start-up, ask the server whether the cookie is still a valid session
  useEffect(() => {
    let active = true
    restoreSession()
      // Any failure, such as no server, leaves the visitor signed out
      .catch(() => null)
      .then((user) => {
        if (!active) return
        // If the visitor signed in while this was running, that result wins
        setAuth((current) => (current.status === 'loading' ? (user ? { status: 'authenticated', user } : signedOut) : current))
      })
    return () => {
      active = false
    }
  }, [])

  const signedIn = useCallback((user) => {
    setNotice('')
    setAuth({ status: 'authenticated', user })
  }, [])

  // Returns true once the server has ended the session. If it could not be reached, the
  // visitor stays signed in (the session is still valid) and sees why.
  const signOut = useCallback(async () => {
    try {
      await logout()
    } catch {
      setNotice('Could not sign you out. Check your connection and try again.')
      return false
    }
    setNotice('')
    setAuth(signedOut)
    return true
  }, [])

  const dismissNotice = useCallback(() => setNotice(''), [])

  const value = useMemo(
    () => ({ ...auth, notice, signedIn, signOut, dismissNotice }),
    [auth, notice, signedIn, signOut, dismissNotice],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
