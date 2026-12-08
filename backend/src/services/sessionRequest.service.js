import { SessionRequest } from '../models/SessionRequest.js'
import { isWithinCampus } from '../utils/geo.js'
import { SESSION_STATUS, toCampusDateTime, VERIFICATION_RULES } from '../utils/sessionRules.js'
import { findDiscoverableUser, toPagination, toPublicProfile } from './publicProfile.js'

const { PENDING, ACCEPTED, DECLINED, CANCELLED, COMPLETED } = SESSION_STATUS
const MAX_QUERY_MS = 5000
const PUBLIC_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// An expected failure, turned into an HTTP response by the controller
export const failure = (status, code, message) => ({ error: { status, code, message } })

export const involving = (userId) => ({ $or: [{ requester: userId }, { recipient: userId }] })
export const pairKey = (a, b) => [String(a), String(b)].sort().join(':')

// Only these details of a participant are sent out
export function toParticipant(user) {
  if (!user) return null
  const { publicId, name, branch, admissionYear } = toPublicProfile(user, user.student)
  return { publicId, name, branch, admissionYear }
}

export const withParticipants = (query) =>
  query.populate({
    path: 'requester recipient',
    select: 'publicId name bio skillsToTeach skillsToLearn availability student',
    populate: { path: 'student', select: 'branch admissionYear' },
  })

// What one participant may see. Built field by field, so nothing internal slips through.
function toView(request, viewerId, now = new Date()) {
  const isRecipient = String(request.recipient?._id) === String(viewerId)
  const cancelledBy = request.cancelledBy && (String(request.cancelledBy) === String(viewerId) ? 'me' : 'them')

  return {
    publicId: request.publicId,
    direction: isRecipient ? 'incoming' : 'outgoing',
    status: request.status,
    // A request nobody answered before its start time can no longer be accepted
    expired: request.status === PENDING && request.startsAt <= now,
    ...toCampusDateTime(request.startsAt),
    durationMinutes: request.durationMinutes,
    startsAt: request.startsAt,
    endsAt: request.endsAt,
    location: request.location,
    message: request.message,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    respondedAt: request.respondedAt,
    cancelledAt: request.cancelledAt,
    cancelledBy,
    // Progress only. GPS coordinates are checked and discarded.
    progress: {
      acceptedLocationChecked: Boolean(request.attendance?.acceptedLocationCheckedAt),
      endLocation: request.attendance?.endedAt ? 'VERIFIED' : request.attendance?.endConfirmedBy?.some((id) => String(id) === String(viewerId)) ? 'WAITING_FOR_PARTNER' : request.attendance?.endConfirmedBy?.length ? 'PARTNER_WAITING_FOR_YOU' : 'NOT_STARTED',
    },
    completedAt: request.completedAt ?? null,
    participant: toParticipant(isRecipient ? request.requester : request.recipient),
  }
}

export const notFoundFailure = () => failure(404, 'REQUEST_NOT_FOUND', 'Session request not found.')

// The request with this public ID, but only if the user takes part in it
export async function findParticipantRequest(publicId, userId) {
  if (!PUBLIC_ID_PATTERN.test(publicId)) return null
  return SessionRequest.findOne({ publicId, ...involving(userId) })
}

export async function view(id, viewerId) {
  return toView(await withParticipants(SessionRequest.findById(id)).lean(), viewerId)
}

export async function createRequest(user, { recipientPublicId, ...details }) {
  if (recipientPublicId === user.publicId) {
    return failure(400, 'CANNOT_REQUEST_SELF', 'You cannot send a request to yourself.')
  }

  // Same visibility rules as discovery. One answer for every kind of unavailable recipient.
  const recipient = await findDiscoverableUser(recipientPublicId, user._id)
  if (!recipient) return failure(404, 'RECIPIENT_NOT_FOUND', 'That student is not available.')

  const activeKey = pairKey(user._id, recipient._id)
  const now = new Date()

  // Free the slot if an earlier request is over. A session already in its end-location
  // check remains active until both students finish.
  const checkOutClosed = new Date(now.getTime() - VERIFICATION_RULES.checkOutGraceMs)
  await SessionRequest.updateMany(
    {
      activeKey,
      $or: [
        { status: PENDING, startsAt: { $lte: now } },
        { status: ACCEPTED, endsAt: { $lte: now }, 'attendance.endConfirmedBy.0': { $exists: false } },
        { status: ACCEPTED, endsAt: { $lte: checkOutClosed } },
      ],
    },
    { $unset: { activeKey: 1 } },
  )

  try {
    const created = await SessionRequest.create({ ...details, requester: user._id, recipient: recipient._id, activeKey })
    return { request: await view(created._id, user._id) }
  } catch (error) {
    if (error.code !== 11000) throw error
    return failure(409, 'ACTIVE_REQUEST_EXISTS', 'There is already an active request between you two.')
  }
}

// Each change is allowed only when `condition` matches, checked and applied in ONE database
// operation. If two changes arrive together, only one can find the old status.
const actions = {
  accept: {
    allowed: (userId) => ({ recipient: userId }),
    from: [PENDING],
    stillOpen: (now) => ({ startsAt: { $gt: now } }),
    update: (userId, now) => ({ $set: { status: ACCEPTED, respondedAt: now, 'attendance.acceptedLocationCheckedAt': now } }),
  },
  decline: {
    allowed: (userId) => ({ recipient: userId }),
    from: [PENDING],
    stillOpen: (now) => ({ startsAt: { $gt: now } }),
    update: (userId, now) => ({ $set: { status: DECLINED, respondedAt: now }, $unset: { activeKey: 1 } }),
  },
  cancel: {
    allowed: involving,
    from: [PENDING, ACCEPTED],
    // Not possible once the session has ended or anyone has checked in
    stillOpen: (now) => ({ endsAt: { $gt: now }, 'attendance.endedAt': null }),
    update: (userId, now) => ({ $set: { status: CANCELLED, cancelledAt: now, cancelledBy: userId }, $unset: { activeKey: 1 } }),
  },
}

export async function changeStatus(user, publicId, actionName, location) {
  const notFound = notFoundFailure()
  if (!PUBLIC_ID_PATTERN.test(publicId)) return notFound
  if (actionName === 'accept' && !isWithinCampus(location)) {
    return failure(422, 'OUTSIDE_CAMPUS_AREA', 'You need to be within 5 km of RNSIT to accept this session.')
  }

  const action = actions[actionName]
  const now = new Date()
  const changed = await SessionRequest.findOneAndUpdate(
    { publicId, status: { $in: action.from }, $and: [action.allowed(user._id), action.stillOpen(now)] },
    action.update(user._id, now),
    { returnDocument: 'after' },
  ).lean()

  if (changed) return { request: await view(changed._id, user._id) }

  // Nothing changed: work out why. Outsiders are told only that it does not exist.
  const current = await SessionRequest.findOne({ publicId, ...involving(user._id) }).lean()
  if (!current) return notFound
  if (actionName !== 'cancel' && String(current.recipient) !== String(user._id)) {
    return failure(403, 'NOT_RECIPIENT', 'Only the person who received the request can do that.')
  }
  if (!action.from.includes(current.status)) {
    return failure(409, 'INVALID_STATUS', `A ${current.status.toLowerCase()} request cannot be changed this way.`)
  }
  if (actionName === 'cancel' && current.attendance?.endConfirmedBy?.length) {
    return failure(409, 'SESSION_END_STARTED', 'A session cannot be cancelled after an end-location check has begun.')
  }
  return failure(409, 'REQUEST_EXPIRED', 'The time for this session has passed.')
}

const lists = {
  incoming: { filter: (userId) => ({ recipient: userId }), sort: { createdAt: -1, _id: -1 } },
  outgoing: { filter: (userId) => ({ requester: userId }), sort: { createdAt: -1, _id: -1 } },
  // Accepted sessions that have not finished, soonest first
  upcoming: {
    filter: (userId, now) => ({ ...involving(userId), status: ACCEPTED, endsAt: { $gt: now } }),
    sort: { startsAt: 1, _id: 1 },
  },
  // Requests still waiting for an answer, in either direction, soonest first
  pending: {
    filter: (userId, now) => ({ ...involving(userId), status: PENDING, startsAt: { $gt: now } }),
    sort: { startsAt: 1, _id: 1 },
  },
  // Completed sessions, and accepted ones whose end time has passed (NOT completed)
  past: {
    filter: (userId, now) => ({
      $and: [involving(userId), { $or: [{ status: COMPLETED }, { status: ACCEPTED, endsAt: { $lte: now } }] }],
    }),
    sort: { startsAt: -1, _id: -1 },
  },
}

export async function listRequests(user, listName, { page, limit }) {
  const now = new Date()
  const filter = lists[listName].filter(user._id, now)

  const [requests, total] = await Promise.all([
    withParticipants(SessionRequest.find(filter))
      .sort(lists[listName].sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .maxTimeMS(MAX_QUERY_MS)
      .lean(),
    SessionRequest.countDocuments(filter).maxTimeMS(MAX_QUERY_MS),
  ])

  return { results: requests.map((request) => toView(request, user._id, now)), pagination: toPagination({ page, limit }, total) }
}
