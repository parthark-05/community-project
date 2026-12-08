import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  END_CONFIRMATION_WINDOW_MS,
  FEEDBACK_WINDOW_MS,
  isAwaitingEndConfirmation,
  isFeedbackOpen,
  selectTrackerSessions,
  shouldPollForCompletion,
} from '../src/utils/sessionTracker.js'

const NOW = Date.parse('2026-12-09T10:00:00Z')
const MIN = 60 * 1000
const session = (id, status, { endedMinutesAgo, completedMinutesAgo } = {}) => {
  const endsAt = new Date(NOW - endedMinutesAgo * MIN).toISOString()
  return {
    publicId: id,
    status,
    startsAt: new Date(NOW - (endedMinutesAgo + 60) * MIN).toISOString(),
    endsAt,
    completedAt: completedMinutesAgo === undefined ? null : new Date(NOW - completedMinutesAgo * MIN).toISOString(),
  }
}

describe('accepted sessions after the scheduled end', () => {
  it('stay visible during the two-hour end-location window', () => {
    const justEnded = session('just-ended', 'ACCEPTED', { endedMinutesAgo: 1 })
    const nearlyClosed = session('nearly-closed', 'ACCEPTED', { endedMinutesAgo: 119 })
    // The backend moves both into `past` and drops them from `upcoming`
    const { active, completed } = selectTrackerSessions([], [justEnded, nearlyClosed], NOW)
    assert.deepEqual(active.map((item) => item.publicId).sort(), ['just-ended', 'nearly-closed'])
    assert.equal(completed.length, 0)
  })

  it('disappear once the confirmation window has closed', () => {
    const expired = session('expired', 'ACCEPTED', { endedMinutesAgo: END_CONFIRMATION_WINDOW_MS / MIN })
    assert.equal(isAwaitingEndConfirmation(expired, NOW), false)
    assert.deepEqual(selectTrackerSessions([], [expired], NOW).active, [])
  })

  it('are not duplicated when the same session is in both lists', () => {
    const item = session('same', 'ACCEPTED', { endedMinutesAgo: 5 })
    assert.equal(selectTrackerSessions([item], [item], NOW).active.length, 1)
  })

  it('keeps future sessions from upcoming and orders everything by start time', () => {
    const later = { ...session('later', 'ACCEPTED', { endedMinutesAgo: -120 }) }
    const waiting = session('waiting', 'ACCEPTED', { endedMinutesAgo: 10 })
    const { active } = selectTrackerSessions([later], [waiting], NOW)
    assert.deepEqual(active.map((item) => item.publicId), ['waiting', 'later'])
  })

  it('ignores cancelled and pending items', () => {
    const cancelled = session('cancelled', 'CANCELLED', { endedMinutesAgo: 5 })
    assert.deepEqual(selectTrackerSessions([cancelled], [cancelled], NOW), { active: [], completed: [] })
  })
})

describe('after both students confirm', () => {
  it('moves the session from the tracker to the feedback list', () => {
    const before = session('s1', 'ACCEPTED', { endedMinutesAgo: 5 })
    assert.equal(selectTrackerSessions([], [before], NOW).active.length, 1)
    assert.equal(selectTrackerSessions([], [before], NOW).completed.length, 0)

    const after = { ...before, status: 'COMPLETED', completedAt: new Date(NOW).toISOString() }
    const result = selectTrackerSessions([], [after], NOW)
    assert.deepEqual(result.active, [])
    assert.deepEqual(result.completed.map((item) => item.publicId), ['s1'])
  })

  it('never shows a feedback form for a session that is only accepted', () => {
    const pending = session('s2', 'ACCEPTED', { endedMinutesAgo: 5 })
    assert.equal(isFeedbackOpen(pending, NOW), false)
    assert.equal(selectTrackerSessions([], [pending], NOW).completed.length, 0)
  })

  it('stops offering feedback after the seven-day window', () => {
    const old = session('old', 'COMPLETED', { endedMinutesAgo: 9000, completedMinutesAgo: FEEDBACK_WINDOW_MS / MIN + 1 })
    assert.equal(isFeedbackOpen(old, NOW), false)
    assert.deepEqual(selectTrackerSessions([], [old], NOW).completed, [])
  })

  it('does not show a completed session as active even if a stale list still has it', () => {
    const done = session('done', 'COMPLETED', { endedMinutesAgo: 5, completedMinutesAgo: 1 })
    const stale = { ...done, status: 'ACCEPTED', completedAt: null }
    assert.deepEqual(selectTrackerSessions([stale], [done], NOW).active, [])
  })
})

describe('polling for the other student', () => {
  it('runs only while an ended session is still waiting for completion', () => {
    const waiting = session('w', 'ACCEPTED', { endedMinutesAgo: 3 })
    const future = session('f', 'ACCEPTED', { endedMinutesAgo: -30 })
    assert.equal(shouldPollForCompletion([waiting], NOW), true)
    assert.equal(shouldPollForCompletion([future], NOW), false)
    assert.equal(shouldPollForCompletion([], NOW), false)
  })
})
