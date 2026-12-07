import { createContext } from 'react'

// Shape: { status: 'loading' | 'authenticated' | 'unauthenticated', user, notice, signedIn,
// signOut, dismissNotice }. See AuthProvider.jsx.
export const AuthContext = createContext(null)
