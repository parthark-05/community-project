import mongoose from 'mongoose'
import { SessionRequest } from '../models/SessionRequest.js'
import { isWithinCampus } from '../utils/geo.js'
import { SESSION_STATUS, VERIFICATION_RULES } from '../utils/sessionRules.js'
import { completeSession } from './completion.service.js'
import { failure, findParticipantRequest, notFoundFailure } from './sessionRequest.service.js'

const { ACCEPTED } = SESSION_STATUS
const { campus, checkOutGraceMs } = VERIFICATION_RULES

const sessionEndOpensAt = (request) => request.endsAt
const sessionEndClosesAt = (request) => new Date(request.endsAt.getTime() + checkOutGraceMs)

// A coordinate is used for this radius check only; it is never written to the database.
export async function endSession(user, publicId, point) {
  const existing = await findParticipantRequest(publicId, user._id)
  if (!existing) return notFoundFailure()
  if (existing.status !== ACCEPTED) return failure(409, 'INVALID_STATUS', `A ${existing.status.toLowerCase()} session cannot be ended.`)
  if (existing.attendance.endedAt) return failure(409, 'ALREADY_ENDED', 'Both students have already confirmed the session end.')
  if (!isWithinCampus(point)) {
    return failure(422, 'OUTSIDE_CAMPUS_AREA', `You need to be within ${campus.radiusMetres / 1000} km of RNSIT to end this session.`)
  }

  const now = new Date()
  if (sessionEndOpensAt(existing) > now) {
    return failure(409, 'TOO_EARLY', 'Session end confirmation opens at the scheduled session end time.')
  }
  if (sessionEndClosesAt(existing) <= now) {
    return failure(409, 'WINDOW_CLOSED', 'The session end confirmation window has passed.')
  }

  let endVerified = false
  let alreadySubmitted = false
  await mongoose.connection.transaction(async (session) => {
    const request = await SessionRequest.findOneAndUpdate(
      { _id: existing._id, status: ACCEPTED, 'attendance.endedAt': null, 'attendance.endConfirmedBy': { $ne: user._id } },
      { $addToSet: { 'attendance.endConfirmedBy': user._id } },
      { returnDocument: 'after', session },
    )
    if (!request) {
      const current = await SessionRequest.findById(existing._id).session(session)
      if (current?.attendance?.endedAt) endVerified = true
      else alreadySubmitted = true
      return
    }
    if ((request.attendance.endConfirmedBy || []).length < 2) return

    await SessionRequest.updateOne(
      { _id: request._id, status: ACCEPTED, 'attendance.endedAt': null },
      { $set: { 'attendance.endedAt': now } },
      { session },
    )
    endVerified = true
  })

  if (!endVerified) {
    if (alreadySubmitted) return { state: 'WAITING_FOR_PARTNER', message: 'Your location is confirmed. Waiting for the other student.' }
    return { state: 'WAITING_FOR_PARTNER', message: 'Your location is confirmed. Waiting for the other student.' }
  }

  const completed = await completeSession(user, publicId)
  if (completed.error) return completed
  return { state: 'COMPLETED', ...completed }
}

// Exposes status only. No coordinates are saved, returned or compared between students.
export async function getVerification(user, publicId) {
  const request = await findParticipantRequest(publicId, user._id)
  if (!request) return notFoundFailure()

  const confirmations = request.attendance.endConfirmedBy || []
  const endLocation = request.attendance.endedAt
    ? 'VERIFIED'
    : confirmations.length === 0
      ? 'NOT_STARTED'
      : confirmations.some((id) => String(id) === String(user._id))
        ? 'WAITING_FOR_PARTNER'
        : 'PARTNER_WAITING_FOR_YOU'

  return {
    verification: {
      status: request.status,
      acceptedLocationChecked: Boolean(request.attendance.acceptedLocationCheckedAt),
      endLocation,
      endLocationOpensAt: sessionEndOpensAt(request),
      endLocationClosesAt: sessionEndClosesAt(request),
      completedAt: request.completedAt,
    },
  }
}
