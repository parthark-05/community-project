import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { env } from '../config/env.js'
import { SessionRequest } from '../models/SessionRequest.js'
import { SESSION_STATUS, VERIFICATION_RULES } from '../utils/sessionRules.js'
import { failure, findParticipantRequest, involving, notFoundFailure } from './sessionRequest.service.js'

const rules = VERIFICATION_RULES.code
const { ACCEPTED } = SESSION_STATUS

// Keyed hash bound to one session, so a stored hash is useless elsewhere
const hashCode = (publicId, code) =>
  createHmac('sha256', env.otpSecret).update(['session-code', publicId, code].join('\n')).digest('hex')

// randomInt is cryptographically secure
const generateCode = () =>
  Array.from({ length: rules.length }, () => rules.alphabet[randomInt(rules.alphabet.length)]).join('')

// The code and check-in window: shortly before the start until the scheduled end
export const checkInWindow = (now) => ({
  startsAt: { $lte: new Date(now.getTime() + VERIFICATION_RULES.checkInOpensBeforeStartMs) },
  endsAt: { $gt: now },
})

export function windowFailure(request, now) {
  if (request.status !== ACCEPTED) {
    return failure(409, 'INVALID_STATUS', `This is not possible for a ${request.status.toLowerCase()} request.`)
  }
  if (request.startsAt.getTime() - VERIFICATION_RULES.checkInOpensBeforeStartMs > now.getTime()) {
    return failure(409, 'TOO_EARLY', 'This opens 15 minutes before the session starts.')
  }
  if (request.endsAt <= now) return failure(409, 'WINDOW_CLOSED', 'The time for this has passed.')
  return null
}

// Returns the code once. Only its hash is stored.
export async function issueSessionCode(user, publicId) {
  const existing = await findParticipantRequest(publicId, user._id)
  if (!existing) return notFoundFailure()

  const now = new Date()
  const code = generateCode()
  const expiresAt = new Date(Math.min(now.getTime() + rules.lifetimeMs, existing.endsAt.getTime()))

  const updated = await SessionRequest.findOneAndUpdate(
    {
      _id: existing._id,
      status: ACCEPTED,
      ...checkInWindow(now),
      'attendance.codeVerifiedAt': null,
      'attendance.codesIssued': { $not: { $gte: rules.maxPerSession } },
      'attendance.codeIssuedAt': { $not: { $gt: new Date(now.getTime() - rules.cooldownMs) } },
    },
    {
      $set: {
        'attendance.codeHash': hashCode(publicId, code),
        'attendance.codeIssuedBy': user._id,
        'attendance.codeIssuedAt': now,
        'attendance.codeExpiresAt': expiresAt,
        'attendance.codeAttempts': 0,
      },
      $inc: { 'attendance.codesIssued': 1 },
    },
    { returnDocument: 'after' },
  )
  if (updated) return { sessionCode: code, expiresAt }

  const current = await SessionRequest.findById(existing._id)
  const closed = windowFailure(current, now)
  if (closed) return closed
  if (current.attendance.codeVerifiedAt) return failure(409, 'CODE_ALREADY_VERIFIED', 'This session is already verified.')
  if (current.attendance.codesIssued >= rules.maxPerSession) {
    return failure(429, 'CODE_LIMIT_REACHED', 'No more codes can be created for this session.')
  }
  return failure(429, 'CODE_COOLDOWN', 'Please wait a little before creating another code.')
}

export async function verifySessionCode(user, publicId, code) {
  const existing = await findParticipantRequest(publicId, user._id)
  if (!existing) return notFoundFailure()

  const now = new Date()
  const invalid = failure(400, 'INVALID_OR_EXPIRED_CODE', 'That code is not valid. Check it or ask for a new one.')

  // The guess is counted and the limit checked in one step, so parallel guesses cannot pass it
  const candidate = await SessionRequest.findOneAndUpdate(
    {
      _id: existing._id,
      ...involving(user._id),
      status: ACCEPTED,
      ...checkInWindow(now),
      'attendance.codeVerifiedAt': null,
      'attendance.codeIssuedBy': { $ne: user._id },
      'attendance.codeHash': { $type: 'string' },
      'attendance.codeExpiresAt': { $gt: now },
      'attendance.codeAttempts': { $lt: rules.maxAttempts },
    },
    { $inc: { 'attendance.codeAttempts': 1 } },
    { returnDocument: 'after' },
  ).select('+attendance.codeHash')

  if (!candidate) {
    const current = await SessionRequest.findById(existing._id)
    const closed = windowFailure(current, now)
    if (closed) return closed
    if (current.attendance.codeVerifiedAt) return failure(409, 'CODE_ALREADY_VERIFIED', 'This session is already verified.')
    if (String(current.attendance.codeIssuedBy) === String(user._id)) {
      return failure(403, 'CANNOT_VERIFY_OWN_CODE', 'The other participant has to enter your code.')
    }
    return invalid
  }

  const stored = candidate.attendance.codeHash
  if (!timingSafeEqual(Buffer.from(hashCode(publicId, code), 'hex'), Buffer.from(stored, 'hex'))) return invalid

  // Succeeds only if the same code is still in place, so it cannot be used twice
  const { modifiedCount } = await SessionRequest.updateOne(
    { _id: candidate._id, status: ACCEPTED, 'attendance.codeHash': stored, 'attendance.codeVerifiedAt': null },
    { $set: { 'attendance.codeVerifiedAt': now }, $unset: { 'attendance.codeHash': 1 } },
  )
  return modifiedCount === 1 ? { verified: true } : invalid
}
