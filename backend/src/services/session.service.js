import { createHash, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'
import { Session } from '../models/Session.js'
import { User } from '../models/User.js'
import { SESSION_IDLE_MS } from '../utils/authRules.js'

// The "__Host-" prefix makes browsers insist on a secure cookie for this exact host
export const SESSION_COOKIE = env.secureCookies ? '__Host-kalasetu_session' : 'kalasetu_session'

const baseOptions = {
  httpOnly: true, // page scripts cannot read it
  secure: env.secureCookies, // HTTPS only, except in local development
  sameSite: 'lax', // not sent with requests started by other websites
  path: '/',
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/
// A plain hash is enough here, because the token is long and random
const hashToken = (token) => createHash('sha256').update(token).digest('hex')
const newExpiry = () => new Date(Date.now() + SESSION_IDLE_MS)

const readToken = (req) => req.cookies?.[SESSION_COOKIE]
const setCookie = (res, token) => res.cookie(SESSION_COOKIE, token, { ...baseOptions, maxAge: SESSION_IDLE_MS })
export const clearSessionCookie = (res) => res.clearCookie(SESSION_COOKIE, baseOptions)

export const hasSessionCookie = (req) => readToken(req) !== undefined

export async function endSession(req) {
  const token = readToken(req)
  if (typeof token === 'string' && TOKEN_PATTERN.test(token)) await Session.deleteOne({ tokenHash: hashToken(token) })
}

export async function startSession(req, res, user) {
  await endSession(req) // a new sign-in always gets a new token
  const token = randomBytes(32).toString('base64url')
  await Session.create({ tokenHash: hashToken(token), user: user._id, expiresAt: newExpiry() })
  setCookie(res, token)
}

// Returns the signed-in user and pushes the expiry 7 days ahead, or returns null
export async function resumeSession(req, res) {
  const token = readToken(req)
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null

  // Only an unexpired session can be extended
  const session = await Session.findOneAndUpdate(
    { tokenHash: hashToken(token), expiresAt: { $gt: new Date() } },
    { expiresAt: newExpiry() },
  ).lean()
  if (!session) return null

  const user = await User.findOne({ _id: session.user, isEmailVerified: true })
  if (!user) {
    await Session.deleteOne({ _id: session._id })
    return null
  }

  setCookie(res, token)
  return user
}
