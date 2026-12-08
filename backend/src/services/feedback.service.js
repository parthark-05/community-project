import mongoose from 'mongoose'
import { Feedback } from '../models/Feedback.js'
import { RewardBalance } from '../models/RewardBalance.js'
import { RewardTransaction } from '../models/RewardTransaction.js'
import { SessionRequest } from '../models/SessionRequest.js'
import { FEEDBACK_RULES, REWARD_KINDS, REWARD_REASONS } from '../utils/rewardRules.js'
import { SESSION_STATUS, toCampusDateTime } from '../utils/sessionRules.js'
import { findDiscoverableUser, toPagination } from './publicProfile.js'
import { award, ensureBalances, lockBalances } from './reward.service.js'
import { failure, findParticipantRequest, notFoundFailure, pairKey, toParticipant, withParticipants } from './sessionRequest.service.js'

const { COMPLETED } = SESSION_STATUS

const closesAt = (request) => new Date(request.completedAt.getTime() + FEEDBACK_RULES.windowMs)
const toOwn = (entry) => entry && { rating: entry.rating, comment: entry.comment, createdAt: entry.createdAt }

function notCompleted() {
  return failure(409, 'SESSION_NOT_COMPLETED', 'Feedback is available only for completed sessions.')
}

export async function submitFeedback(user, publicId, { rating, comment, creditsToGive = 0 }) {
  const request = await findParticipantRequest(publicId, user._id)
  if (!request) return notFoundFailure()
  if (request.status !== COMPLETED) return notCompleted()
  if (closesAt(request) <= new Date()) return failure(409, 'FEEDBACK_CLOSED', 'The time for feedback has passed.')

  const recipient = String(request.requester) === String(user._id) ? request.recipient : request.requester
  const isLearner = String(request.requester) === String(user._id)
  if (creditsToGive > 0 && !isLearner) {
    return failure(403, 'CREDITS_ONLY_LEARNER', 'Only the student who requested to learn can thank the instructor with credits.')
  }
  await ensureBalances([request.requester, request.recipient])

  let saved
  const insufficientCredits = new Error('INSUFFICIENT_RECOGNITION_CREDITS')
  try {
    await mongoose.connection.transaction(async (session) => {
      const now = new Date()
      // Writing here first makes two simultaneous submissions take turns
      await lockBalances([request.requester, request.recipient], session)

      let creditTransfer = { sent: 0, received: 0 }
      if (creditsToGive > 0) {
        const senderBalance = await RewardBalance.findOneAndUpdate(
          { user: request.requester, credits: { $gte: creditsToGive } },
          { $inc: { credits: -creditsToGive } },
          { returnDocument: 'after', session },
        )
        if (!senderBalance) throw insufficientCredits

        const receiverBalance = await RewardBalance.findOneAndUpdate(
          { user: request.recipient },
          { $inc: { credits: creditsToGive } },
          { returnDocument: 'after', session },
        )
        const day = toCampusDateTime(now).date
        const sharedPair = pairKey(request.requester, request.recipient)
        await RewardTransaction.create(
          [
            { user: request.requester, sessionRequest: request._id, pairKey: sharedPair, day, kind: REWARD_KINDS.CREDIT, reason: REWARD_REASONS.CREDIT_GIFT_SENT, amount: creditsToGive, balanceAfter: senderBalance.credits },
            { user: request.recipient, sessionRequest: request._id, pairKey: sharedPair, day, kind: REWARD_KINDS.CREDIT, reason: REWARD_REASONS.CREDIT_GIFT_RECEIVED, amount: creditsToGive, balanceAfter: receiverBalance.credits },
          ],
          { session, ordered: true },
        )
        creditTransfer = { sent: creditsToGive, received: creditsToGive }
      }

      const other = await Feedback.findOne({ sessionRequest: request._id, author: recipient }).session(session)
      const [entry] = await Feedback.create(
        [{ sessionRequest: request._id, author: user._id, recipient, rating, comment, visibleAt: other ? now : closesAt(request) }],
        { session },
      )
      // Both have now written, so both become visible
      if (other) await Feedback.updateOne({ _id: other._id }, { visibleAt: now }, { session })

      const rewards = await award(user._id, REWARD_REASONS.FEEDBACK, request, now, session)
      saved = { feedback: toOwn(entry), visibleToOther: Boolean(other), rewards, creditTransfer }
    })
  } catch (error) {
    if (error === insufficientCredits) return failure(409, 'INSUFFICIENT_RECOGNITION_CREDITS', 'You do not have enough Recognition Credits for that thank-you.')
    if (error.code !== 11000) throw error
    return failure(409, 'FEEDBACK_ALREADY_SUBMITTED', 'You have already given feedback for this session.')
  }
  return saved
}

// For one session: what you wrote, and what you received once it is revealed
export async function getSessionFeedback(user, publicId) {
  const request = await findParticipantRequest(publicId, user._id)
  if (!request) return notFoundFailure()
  if (request.status !== COMPLETED) return notCompleted()

  const entries = await Feedback.find({ sessionRequest: request._id }).lean()
  const mine = entries.find((entry) => String(entry.author) === String(user._id))
  const theirs = entries.find((entry) => String(entry.recipient) === String(user._id))
  const revealed = theirs && theirs.visibleAt <= new Date()

  // Whether the other person has written is not disclosed while their feedback is hidden
  return { submitted: toOwn(mine) ?? null, received: revealed ? toOwn(theirs) : null, closesAt: closesAt(request) }
}

async function ratingSummary(userId) {
  const [summary] = await Feedback.aggregate([
    { $match: { recipient: userId, visibleAt: { $lte: new Date() } } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ])
  return { average: summary ? Math.round(summary.average * 10) / 10 : null, count: summary?.count ?? 0 }
}

// Your own revealed feedback and average
export async function listReceived(user, { page, limit }) {
  const filter = { recipient: user._id, visibleAt: { $lte: new Date() } }
  const [entries, total, summary] = await Promise.all([
    Feedback.find(filter).sort({ visibleAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Feedback.countDocuments(filter),
    ratingSummary(user._id),
  ])
  // Adds the authors' public details through their session requests
  const requests = await withParticipants(
    SessionRequest.find({ _id: { $in: entries.map((entry) => entry.sessionRequest) } }),
  ).lean()
  const byId = new Map(requests.map((request) => [String(request._id), request]))

  return {
    summary,
    results: entries.map((entry) => {
      const request = byId.get(String(entry.sessionRequest))
      const author = [request?.requester, request?.recipient].find((person) => String(person?._id) === String(entry.author))
      return { ...toOwn(entry), sessionRequestId: request?.publicId ?? null, from: toParticipant(author) }
    }),
    pagination: toPagination({ page, limit }, total),
  }
}

// What other students may see: only a combined figure, and only once there are enough
// ratings that no single person's rating can be read from it
export async function getPublicRating(user, publicId) {
  const target = publicId === user.publicId ? user : await findDiscoverableUser(publicId, user._id)
  if (!target) return failure(404, 'STUDENT_NOT_FOUND', 'That student is not available.')

  const summary = await ratingSummary(target._id)
  const enough = summary.count >= FEEDBACK_RULES.minRatingsForPublicAverage
  return {
    rating: enough ? summary : { average: null, count: null },
    minimumRatings: FEEDBACK_RULES.minRatingsForPublicAverage,
  }
}
