// TEMPORARY, DEVELOPMENT ONLY. This is NOT real authentication: anyone who knows a
// user ID can act as that user. Delete this file when session-based sign-in exists.
import { env } from '../config/env.js'
import { User } from '../models/User.js'

const DEV_HEADER = 'X-Dev-User-Id'
const LOCAL_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

// Returns the existing user named by the header, or null. It never creates users.
export async function findDevUser(req) {
  if (!env.devAuthEnabled) return null
  // Only requests from this computer are accepted
  if (!LOCAL_ADDRESSES.has(req.socket.remoteAddress)) return null

  const userId = req.get(DEV_HEADER)
  if (!userId || !/^[a-f0-9]{24}$/i.test(userId)) return null

  return User.findById(userId)
}
