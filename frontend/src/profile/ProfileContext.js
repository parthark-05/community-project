import { createContext } from 'react'

// Shape: { status: 'idle' | 'loading' | 'ready' | 'error', profile, error, reload, save }
export const ProfileContext = createContext(null)
