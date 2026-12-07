import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth.js'
import { createProfile, getProfile, updateProfile } from '../services/profileService.js'
import { ProfileContext } from './ProfileContext.js'

const empty = { status: 'idle', profile: null, error: '' }

// Holds the signed-in member's profile, in memory only. It is loaded when someone signs in
// or their session is restored, and dropped as soon as they are signed out.
export function ProfileProvider({ children }) {
  const { user } = useAuth()
  const memberId = user?.publicId ?? null
  const [state, setState] = useState(empty)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!memberId) {
      setState(empty)
      return undefined
    }
    let active = true
    setState({ status: 'loading', profile: null, error: '' })
    getProfile().then(
      (profile) => active && setState({ status: 'ready', profile, error: '' }),
      (failure) => active && setState({ status: 'error', profile: null, error: failure?.message || 'Could not load your profile.' }),
    )
    return () => {
      active = false
    }
  }, [memberId, attempt])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])

  // Creates the profile if it is not complete yet, otherwise updates it. Errors are thrown
  // to the form, which shows them next to the fields.
  const save = useCallback(async (fields, { creating }) => {
    const profile = await (creating ? createProfile(fields) : updateProfile(fields))
    setState({ status: 'ready', profile, error: '' })
    return profile
  }, [])

  const value = useMemo(() => ({ ...state, reload, save }), [state, reload, save])
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}
