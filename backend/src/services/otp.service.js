import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { env } from '../config/env.js'
import { OtpChallenge } from '../models/OtpChallenge.js'
import { OTP_RULES } from '../utils/authRules.js'

// A keyed hash: without OTP_SECRET, a 6-digit code cannot be recovered by trying them all
const hmac = (...parts) => createHmac('sha256', env.otpSecret).update(parts.join('\n')).digest('hex')

const challengeKey = (purpose, email) => hmac('key', purpose, email)
const hashCode = (key, code) => hmac('code', key, code)

// randomInt is cryptographically secure
const generateCode = () => String(randomInt(0, 10 ** OTP_RULES.digits)).padStart(OTP_RULES.digits, '0')

const secondsUntil = (time, now) => Math.max(1, Math.ceil((time - now) / 1000))

// Starts a new code, replacing any earlier one, if the resend limits allow it.
// When deliverable is false nothing usable is stored, but the limits still apply.
// Returns { allowed: true, code } or { allowed: false, retryAfterSeconds }.
export async function issueCode(purpose, email, { deliverable }) {
  const key = challengeKey(purpose, email)
  const now = Date.now()
  const current = await OtpChallenge.findOne({ key }).lean()

  let windowStartedAt = now
  let sendCount = 1

  if (current) {
    const cooldownEnds = current.lastSentAt.getTime() + OTP_RULES.resendCooldownMs
    const windowEnds = current.windowStartedAt.getTime() + OTP_RULES.sendWindowMs
    const sameWindow = now < windowEnds

    if (sameWindow && current.sendCount >= OTP_RULES.maxSendsPerWindow) {
      return { allowed: false, retryAfterSeconds: secondsUntil(Math.max(windowEnds, cooldownEnds), now) }
    }
    if (now < cooldownEnds) return { allowed: false, retryAfterSeconds: secondsUntil(cooldownEnds, now) }

    if (sameWindow) {
      windowStartedAt = current.windowStartedAt.getTime()
      sendCount = current.sendCount + 1
    }
  }

  const code = deliverable ? generateCode() : null
  const expiresAt = now + OTP_RULES.lifetimeMs
  const next = {
    codeHash: code ? hashCode(key, code) : null,
    expiresAt: new Date(expiresAt),
    attempts: 0,
    lastSentAt: new Date(now),
    sendCount,
    windowStartedAt: new Date(windowStartedAt),
    purgeAt: new Date(Math.max(expiresAt, windowStartedAt + OTP_RULES.sendWindowMs)),
  }
  const blocked = { allowed: false, retryAfterSeconds: secondsUntil(now + OTP_RULES.resendCooldownMs, now) }

  // The conditions below stop two simultaneous requests from both getting a code
  if (current) {
    const { matchedCount } = await OtpChallenge.updateOne({ key, lastSentAt: current.lastSentAt }, next)
    if (!matchedCount) return blocked
  } else {
    try {
      await OtpChallenge.create({ key, ...next })
    } catch (error) {
      if (error.code === 11000) return blocked
      throw error
    }
  }

  return { allowed: true, code }
}

// True only once for a correct, unexpired code with attempts remaining
export async function consumeCode(purpose, email, code) {
  const key = challengeKey(purpose, email)

  // Counting the attempt and checking the limit happen in one step, so parallel
  // guesses cannot get past the limit
  const challenge = await OtpChallenge.findOneAndUpdate(
    { key, codeHash: { $ne: null }, expiresAt: { $gt: new Date() }, attempts: { $lt: OTP_RULES.maxAttempts } },
    { $inc: { attempts: 1 } },
  ).lean()
  if (!challenge) return false

  const given = Buffer.from(hashCode(key, code), 'hex')
  if (!timingSafeEqual(given, Buffer.from(challenge.codeHash, 'hex'))) return false

  // Removing the hash only if it is still there means a code cannot be used twice
  const { modifiedCount } = await OtpChallenge.updateOne(
    { _id: challenge._id, codeHash: challenge.codeHash },
    { codeHash: null },
  )
  return modifiedCount === 1
}
