import { setTimeout as wait } from 'node:timers/promises'
import { completeLogin, completeRegistration, requestCode } from '../services/auth.service.js'
import { checkEligibility, ELIGIBILITY } from '../services/eligibility.service.js'
import { emailService } from '../services/email.service.js'
import { clearSessionCookie, endSession, startSession } from '../services/session.service.js'
import { OTP_PURPOSES, OTP_RULES } from '../utils/authRules.js'
import { COLLEGE_EMAIL_DOMAIN, isCollegeEmail, normalizeEmail } from '../utils/collegeEmail.js'

// Every well-formed email gets at least this delay, so that response time does not
// hint at how many database lookups were needed
const MIN_RESPONSE_MS = 800

const readEmail = (value) => (typeof value === 'string' && isCollegeEmail(value) ? normalizeEmail(value) : null)
const readCode = (value) => {
  const code = typeof value === 'string' ? value.trim() : ''
  return new RegExp(`^\\d{${OTP_RULES.digits}}$`).test(code) ? code : null
}

// The format rule is public, so saying an email is badly formed reveals nothing
function sendInvalidEmail(res) {
  res.status(400).json({
    code: ELIGIBILITY.INVALID_EMAIL,
    message: `Enter a valid college email ending in @${COLLEGE_EMAIL_DOMAIN}.`,
  })
}

export async function postCheckEligibility(req, res) {
  const [code] = await Promise.all([checkEligibility(req.body?.collegeEmail), wait(MIN_RESPONSE_MS)])

  if (code === ELIGIBILITY.INVALID_EMAIL) return sendInvalidEmail(res)

  // Deliberately identical for "eligible", "not found" and "already registered".
  // The real outcome (code) stays on the server. Do not add it to this response.
  res.status(200).json({
    code: 'REQUEST_RECEIVED',
    message: 'If this email is eligible to register, you will be able to continue with email verification.',
  })
}

function requestHandler(purpose) {
  return async (req, res) => {
    const email = readEmail(req.body?.collegeEmail)
    if (!email) return sendInvalidEmail(res)

    // Checked before looking anyone up, so the answer is the same for every email
    if (!emailService.isConfigured()) {
      return res.status(503).json({ code: 'EMAIL_UNAVAILABLE', message: 'Sign-in codes cannot be sent right now.' })
    }

    const [result] = await Promise.all([requestCode(purpose, email), wait(MIN_RESPONSE_MS)])

    // Applies equally to emails that were never going to receive a code
    if (!result.allowed) {
      res.set('Retry-After', String(result.retryAfterSeconds))
      return res.status(429).json({
        code: 'OTP_RESEND_LIMIT',
        message: 'Please wait before asking for another code.',
        retryAfterSeconds: result.retryAfterSeconds,
      })
    }

    // Identical whether or not a code was actually sent
    res.status(200).json({
      code: 'OTP_REQUESTED',
      message: 'If this email can be used here, a 6-digit code has been sent to it.',
      expiresInSeconds: OTP_RULES.lifetimeMs / 1000,
      resendAfterSeconds: OTP_RULES.resendCooldownMs / 1000,
    })
  }
}

function verifyHandler(complete, successStatus) {
  return async (req, res) => {
    const email = readEmail(req.body?.collegeEmail)
    if (!email) return sendInvalidEmail(res)

    const code = readCode(req.body?.otp)
    const user = code ? await complete(email, code) : null

    // One answer for every failure: wrong, expired, used up, or no such account
    if (!user) {
      return res.status(400).json({
        code: 'INVALID_OR_EXPIRED_CODE',
        message: 'That code is not valid. Check it or request a new one.',
      })
    }

    await startSession(req, res, user)
    res.status(successStatus).json({ user: toAccount(user) })
  }
}

const toAccount = (user) => ({
  publicId: user.publicId,
  collegeEmail: user.collegeEmail,
  profileCompleted: user.profileCompleted,
})

export const postRegisterRequest = requestHandler(OTP_PURPOSES.REGISTER)
export const postRegisterVerify = verifyHandler(completeRegistration, 201)
export const postLoginRequest = requestHandler(OTP_PURPOSES.LOGIN)
export const postLoginVerify = verifyHandler(completeLogin, 200)

export function getMe(req, res) {
  res.json({ user: toAccount(req.user) })
}

// Succeeds even without a valid session, so signing out twice is harmless
export async function postLogout(req, res) {
  await endSession(req)
  clearSessionCookie(res)
  res.status(204).end()
}
