import mongoose from 'mongoose'
import { SessionRequest } from '../models/SessionRequest.js'
import { isWithinCampus } from '../utils/geo.js'
import { SESSION_STATUS, VERIFICATION_RULES } from '../utils/sessionRules.js'
import { checkInWindow, windowFailure } from './sessionCode.service.js'
import { failure, findParticipantRequest, notFoundFailure } from './sessionRequest.service.js'

const { ACCEPTED } = SESSION_STATUS
const { campus, checkOutGraceMs, minAttendanceFraction } = VERIFICATION_RULES

export const earliestCheckOut = (request) =>
  new Date(request.attendance.checkedInAt.getTime() + request.durationMinutes * 60000 * minAttendanceFraction)
export const latestCheckOut = (request) => new Date(request.endsAt.getTime() + checkOutGraceMs)

const phases = {
  CHECK_IN: {
    label: 'check-in',
    done: 'checkedInAt',
    confirmed: 'checkInBy',
    open: (now) => ({ ...checkInWindow(now), 'attendance.codeVerifiedAt': { $ne: null } }),
    onAccepted: (now) => ({ $min: { 'attendance.checkInStartedAt': now } }),
    why(request, now) {
      const closed = windowFailure(request, now)
      if (closed) return closed
      if (!request.attendance.codeVerifiedAt) return failure(409, 'CODE_NOT_VERIFIED', 'Verify the session code first.')
      return null
    },
    expires: (request) => request.endsAt,
  },
  CHECK_OUT: {
    label: 'check-out',
    done: 'checkedOutAt',
    confirmed: 'checkOutBy',
    open: (now) => ({ 'attendance.checkedInAt': { $ne: null }, endsAt: { $gt: new Date(now.getTime() - checkOutGraceMs) } }),
    onAccepted: () => ({}),
    why(request, now) {
      if (request.status !== ACCEPTED) {
        return failure(409, 'INVALID_STATUS', `This is not possible for a ${request.status.toLowerCase()} request.`)
      }
      if (!request.attendance.checkedInAt) return failure(409, 'NOT_CHECKED_IN', 'Both of you need to check in first.')
      if (latestCheckOut(request) <= now) return failure(409, 'WINDOW_CLOSED', 'The time for check-out has passed.')
      if (earliestCheckOut(request) > now) {
        return failure(409, 'TOO_EARLY', 'Check-out opens after half of the session time has passed.')
      }
      return null
    },
    expires: latestCheckOut,
  },
}

// Thrown inside a transaction to undo it and return an ordinary error response
class Rejected extends Error {
  constructor(result) {
    super('rejected')
    this.result = result
  }
}

// Each participant's position is compared with the campus only, never with the other's.
// It is used for that one comparison and then discarded.
async function submitLocation(phaseName, user, publicId, point) {
  const phase = phases[phaseName]
  const existing = await findParticipantRequest(publicId, user._id)
  if (!existing) return notFoundFailure()

  const alreadyDone = failure(409, `ALREADY_${phaseName.replace('CHECK_', 'CHECKED_')}`, `You have both completed ${phase.label}.`)
  const now = new Date()
  const blocked = existing.attendance[phase.done] ? alreadyDone : phase.why(existing, now)
  if (blocked) return blocked

  // Refusing one person changes nothing for either of them
  if (!isWithinCampus(point)) {
    return failure(422, 'OUTSIDE_CAMPUS_AREA', `You need to be within ${campus.radiusMetres / 1000} km of the RNSIT campus for ${phase.label}.`)
  }

  const confirmed = `attendance.${phase.confirmed}`
  let result
  try {
    // A transaction: if both people submit at the same moment, one is automatically
    // repeated after the other, and sees its result
    await mongoose.connection.transaction(async (session) => {
      const request = await SessionRequest.findOneAndUpdate(
        { _id: existing._id, status: ACCEPTED, ...phase.open(now), [`attendance.${phase.done}`]: null, [confirmed]: { $ne: user._id } },
        { $addToSet: { [confirmed]: user._id }, ...phase.onAccepted(now) },
        { returnDocument: 'after', session },
      )
      if (!request) {
        const current = await SessionRequest.findById(existing._id).session(session)
        const reason = current.attendance[phase.done] ? alreadyDone : phase.why(current, now)
        throw new Rejected(reason ?? failure(409, 'ALREADY_SUBMITTED', `Your ${phase.label} is waiting for the other participant.`))
      }
      if (phaseName === 'CHECK_OUT' && earliestCheckOut(request) > now) throw new Rejected(phase.why(request, now))

      // Only the two participants can be in the list, each at most once
      if (request.attendance[phase.confirmed].length < 2) {
        result = { state: 'WAITING_FOR_PARTNER', expiresAt: phase.expires(request) }
        return
      }
      await SessionRequest.updateOne({ _id: request._id }, { $set: { [`attendance.${phase.done}`]: now } }, { session })
      result = { state: 'VERIFIED' }
    })
  } catch (error) {
    if (error instanceof Rejected) return error.result
    throw error
  }
  return result
}

export const checkIn = (user, publicId, point) => submitLocation('CHECK_IN', user, publicId, point)
export const checkOut = (user, publicId, point) => submitLocation('CHECK_OUT', user, publicId, point)

// Where the verification has got to, from this participant's point of view
export async function getVerification(user, publicId) {
  const request = await findParticipantRequest(publicId, user._id)
  if (!request) return notFoundFailure()

  const now = new Date()
  const progress = (phaseName) => {
    const { done, confirmed } = phases[phaseName]
    if (request.attendance[done]) return 'VERIFIED'
    const who = request.attendance[confirmed] ?? []
    if (who.length === 0) return 'NOT_STARTED'
    return who.some((id) => String(id) === String(user._id)) ? 'WAITING_FOR_PARTNER' : 'PARTNER_WAITING_FOR_YOU'
  }
  const { attendance } = request
  const codeActive = !attendance.codeVerifiedAt && attendance.codeExpiresAt > now
  const mine = String(attendance.codeIssuedBy) === String(user._id)

  return {
    verification: {
      status: request.status,
      code: attendance.codeVerifiedAt ? 'VERIFIED' : codeActive ? (mine ? 'YOU_ARE_SHOWING' : 'READY_FOR_YOU_TO_ENTER') : 'NONE',
      checkIn: progress('CHECK_IN'),
      checkOut: progress('CHECK_OUT'),
      checkInOpensAt: new Date(request.startsAt.getTime() - VERIFICATION_RULES.checkInOpensBeforeStartMs),
      checkInClosesAt: request.endsAt,
      checkOutOpensAt: attendance.checkedInAt ? earliestCheckOut(request) : null,
      checkOutClosesAt: latestCheckOut(request),
      completedAt: request.completedAt,
    },
  }
}
