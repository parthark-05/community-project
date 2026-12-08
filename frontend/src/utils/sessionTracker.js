// Decides which sessions the dashboard tracker shows. Kept free of React so it can be tested.
//
// The backend splits sessions like this:
//   upcoming: ACCEPTED sessions whose scheduled end is still in the future
//   past:     COMPLETED sessions, plus ACCEPTED sessions whose scheduled end has passed
// A session whose end has passed but is still ACCEPTED is NOT finished: both students
// still have to confirm their location. The tracker therefore needs `past` as well.

// Mirror the backend: VERIFICATION_RULES.checkOutGraceMs and FEEDBACK_RULES.windowMs
export const END_CONFIRMATION_WINDOW_MS = 2 * 60 * 60 * 1000
export const FEEDBACK_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

const toTime = (value) => new Date(value).getTime()

// Scheduled end has passed, both students have not both confirmed yet, window still open
export function isAwaitingEndConfirmation(session, now = Date.now()) {
  if (session.status !== 'ACCEPTED') return false
  const endsAt = toTime(session.endsAt)
  return endsAt <= now && now < endsAt + END_CONFIRMATION_WINDOW_MS
}

// Feedback is only possible for COMPLETED sessions, for a limited time after completion
export function isFeedbackOpen(session, now = Date.now()) {
  if (session.status !== 'COMPLETED') return false
  if (!session.completedAt) return true
  return now < toTime(session.completedAt) + FEEDBACK_WINDOW_MS
}

export function selectTrackerSessions(upcoming = [], past = [], now = Date.now()) {
  const completed = past.filter((session) => isFeedbackOpen(session, now))
  const completedIds = new Set(past.filter((session) => session.status === 'COMPLETED').map((session) => session.publicId))

  const active = new Map()
  for (const session of upcoming) if (session.status === 'ACCEPTED') active.set(session.publicId, session)
  for (const session of past) if (isAwaitingEndConfirmation(session, now)) active.set(session.publicId, session)
  for (const id of completedIds) active.delete(id)

  return {
    active: [...active.values()].sort((a, b) => toTime(a.startsAt) - toTime(b.startsAt)),
    completed,
  }
}

// While a session's end has passed and it is not complete, the other student may confirm
// at any moment, so the tracker should keep checking.
export function shouldPollForCompletion(active, now = Date.now()) {
  return active.some((session) => toTime(session.endsAt) <= now)
}
