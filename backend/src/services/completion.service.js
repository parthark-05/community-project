import mongoose from 'mongoose'
import { SessionRequest } from '../models/SessionRequest.js'
import { REWARD_REASONS } from '../utils/rewardRules.js'
import { SESSION_STATUS } from '../utils/sessionRules.js'
import { award, ensureBalances, lockBalances, rewardedSessionsToday } from './reward.service.js'
import { failure, findParticipantRequest, notFoundFailure, view } from './sessionRequest.service.js'

const { ACCEPTED, COMPLETED } = SESSION_STATUS

function whyNot(request) {
  if (request.status === COMPLETED) return failure(409, 'ALREADY_COMPLETED', 'This session is already completed.')
  if (request.status !== ACCEPTED) {
    return failure(409, 'INVALID_STATUS', `A ${request.status.toLowerCase()} request cannot be completed.`)
  }
  return failure(409, 'NOT_ENDED', 'Both of you need to confirm your location at the end of the session first.')
}

export async function completeSession(user, publicId) {
  const existing = await findParticipantRequest(publicId, user._id)
  if (!existing) return notFoundFailure()
  if (existing.status !== ACCEPTED || !existing.attendance.endedAt) return whyNot(existing)

  const participants = [existing.requester, existing.recipient]
  await ensureBalances(participants)

  let rewards = null
  // Status change and all awards succeed together or not at all
  await mongoose.connection.transaction(async (session) => {
    rewards = null // the transaction may be run again after a clash
    const now = new Date()
    const request = await SessionRequest.findOneAndUpdate(
      { _id: existing._id, status: ACCEPTED, 'attendance.endedAt': { $ne: null } },
      { $set: { status: COMPLETED, completedAt: now }, $unset: { activeKey: 1 } },
      { returnDocument: 'after', session },
    )
    if (!request) return // someone else completed it first

    await lockBalances(participants, session)
    const eligible = (await rewardedSessionsToday(request, now, session)) === 0
    rewards = { eligible, credits: 0, xp: 0 }
    if (eligible) {
      for (const participant of participants) {
        // The requester is the learner for a proposed learning session; the recipient
        // teaches the skill they listed. Credits are peer-awarded separately.
        const xp = String(participant) === String(request.requester) ? 50 : 75
        const given = await award(participant, REWARD_REASONS.SESSION, request, now, session, { credits: 0, xp })
        if (String(participant) === String(user._id)) Object.assign(rewards, given)
      }
    }
  })

  if (!rewards) return whyNot(await SessionRequest.findById(existing._id))
  return { request: await view(existing._id, user._id), rewards }
}
