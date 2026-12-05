import { clearSessionCookie, hasSessionCookie, resumeSession } from '../services/session.service.js'
import { findDevUser } from './devAuth.js'

// Every protected route uses this. On success, req.user is the signed-in User.
export async function requireAuth(req, res, next) {
  let user = null

  if (hasSessionCookie(req)) {
    // A real session always takes priority. If it is invalid, there is no fallback.
    user = await resumeSession(req, res)
    if (!user) clearSessionCookie(res)
  } else {
    // Local development only: returns null unless explicitly switched on (see devAuth.js)
    user = await findDevUser(req)
  }

  if (!user) {
    return res.status(401).json({ code: 'UNAUTHENTICATED', message: 'Sign in is required.' })
  }

  req.user = user
  next()
}
