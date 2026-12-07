import { rateLimit } from 'express-rate-limit'

// Counts are kept in memory, so they reset when the server restarts.

const WINDOW_MS = 15 * 60 * 1000

function discoveryLimit(options) {
  return rateLimit({
    windowMs: WINDOW_MS,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests. Please try again later.' },
    ...options,
  })
}

// Checked BEFORE sign-in, per IP address. Generous, because many students can share
// one campus network address. Shared by both discovery endpoints.
export const discoveryIpLimiter = discoveryLimit({ limit: 600, identifier: 'discovery-ip' })

// Checked AFTER sign-in, per user, so one account cannot page through everyone quickly.
// Shared by both discovery endpoints.
export const discoveryUserLimiter = discoveryLimit({
  limit: 100,
  identifier: 'discovery-user',
  keyGenerator: (req) => req.user.id,
})

// Per signed-in user, so one account cannot flood others with session requests
export const sessionCreateLimiter = discoveryLimit({
  limit: 20,
  identifier: 'session-create',
  keyGenerator: (req) => req.user.id,
})

const perUser = (identifier, limit) => discoveryLimit({ limit, identifier, keyGenerator: (req) => req.user.id })

// Creating and entering session codes, together
export const sessionCodeLimiter = perUser('session-code', 30)
// Check-in, check-out, completion and feedback, together
export const sessionActionLimiter = perUser('session-action', 40)
// Credits, XP and ratings
export const recognitionReadLimiter = perUser('recognition-read', 200)

const tooManyAttempts ={ code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please try again later.' }

function authLimit(identifier, limit) {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    identifier,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: tooManyAttempts,
  })
}

// Per IP address, shared by registration and login. Each email also has its own
// resend and attempt limits (see otp.service.js).
export const otpRequestLimiter = authLimit('otp-request', 30)
export const otpVerifyLimiter = authLimit('otp-verify', 60)

// Limits how often one IP address can call the eligibility check.
export const eligibilityLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20, // requests allowed per IP address in each window
  standardHeaders: 'draft-8', // tells callers their remaining allowance
  legacyHeaders: false,
  message: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many attempts. Please try again later.',
  },
})
