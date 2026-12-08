import { useCallback, useEffect, useState } from 'react'
import {
  confirmSessionEnd,
  getRewardBalance,
  getSessionFeedback,
  getSessionRequests,
  getSessionVerification,
  submitSessionFeedback,
} from '../services/sessionService.js'
import { getBrowserLocation } from '../utils/browserLocation.js'

const asDate = (value) => new Date(value).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const asTime = (value) => new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

function endProgress(status) {
  return ({
    VERIFIED: 'Both students confirmed their location at the end.',
    WAITING_FOR_PARTNER: 'Your location is confirmed. Waiting for the other student.',
    PARTNER_WAITING_FOR_YOU: 'The other student confirmed their location. Confirm yours to finish.',
    NOT_STARTED: 'Neither student has confirmed the end location yet.',
  })[status] || 'Refresh to check the end-location status.'
}

export default function BackendSessionTracker({ onBalanceChange }) {
  const [sessions, setSessions] = useState([])
  const [completedSessions, setCompletedSessions] = useState([])
  const [verification, setVerification] = useState({})
  const [feedback, setFeedback] = useState({})
  const [drafts, setDrafts] = useState({})
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [balance, setBalance] = useState({ credits: 0, xp: 0 })
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(timer)
  }, [])

  const refresh = useCallback(async ({ initial = false } = {}) => {
    if (initial) setLoading(true)
    setError('')
    try {
      const [upcoming, past, rewards] = await Promise.all([
        getSessionRequests('upcoming'),
        getSessionRequests('past'),
        getRewardBalance(),
      ])
      const completed = past.filter((item) => item.status === 'COMPLETED')
      const [checks, feedbackStatus] = await Promise.all([
        Promise.all(upcoming.map(async (item) => [item.publicId, (await getSessionVerification(item.publicId)).verification])),
        Promise.all(completed.map(async (item) => [item.publicId, await getSessionFeedback(item.publicId)])),
      ])
      setSessions(upcoming)
      setCompletedSessions(completed)
      setVerification(Object.fromEntries(checks))
      setFeedback(Object.fromEntries(feedbackStatus))
      setBalance(rewards)
      onBalanceChange?.(rewards)
    } catch (requestError) {
      setError(requestError.message || 'Could not load your campus sessions.')
    } finally {
      if (initial) setLoading(false)
    }
  }, [onBalanceChange])

  useEffect(() => { void refresh({ initial: true }) }, [refresh])

  const endSession = async (session) => {
    const id = session.publicId
    setBusyId(id)
    setError('')
    setMessage('')
    try {
      const point = await getBrowserLocation()
      const result = await confirmSessionEnd(id, point)
      if (result.state === 'COMPLETED') {
        setMessage(`Session complete. +${result.rewards?.xp ?? 0} XP earned. Your feedback form is ready below.`)
      } else {
        setMessage(result.message || 'Your location is confirmed. Waiting for the other student.')
      }
      await refresh()
    } catch (actionError) {
      setError(actionError.message || 'Could not confirm your session end.')
    } finally {
      setBusyId('')
    }
  }

  const sendFeedback = async (session) => {
    const id = session.publicId
    const draft = drafts[id] || { rating: 5, comment: '', creditsToGive: 0 }
    setBusyId(id)
    setError('')
    setMessage('')
    try {
      const result = await submitSessionFeedback(id, { rating: Number(draft.rating), comment: draft.comment, creditsToGive: Number(draft.creditsToGive) || 0 })
      setMessage(result.creditTransfer?.sent ? `Thanks for your feedback. You sent ${result.creditTransfer.sent} Recognition Credits to your instructor.` : 'Thanks for sharing your feedback.')
      await refresh()
    } catch (actionError) {
      setError(actionError.message || 'Could not save your feedback.')
    } finally {
      setBusyId('')
    }
  }

  return <section className="dashboard-section backend-session-tracker" id="session-tracker">
    <div className="section-heading"><div><span className="section-kicker">CONFIRMED CAMPUS MEETUPS</span><h2>Live 5 km Session Tracker</h2><p className="matches-subtitle">Accept and end sessions on campus. Both students confirm their location; GPS coordinates are checked and discarded.</p></div><span className="zone-chip"><span /> RNSIT · 5 km radius</span></div>
    <div className="dashboard-panel backend-session-panel">
      <div className="backend-session-toolbar"><span>Your balance · {balance.credits} Recognition Credits · {balance.xp} XP</span><button className="subtle-action" type="button" onClick={() => refresh()} disabled={loading}>Refresh sessions</button></div>
      {message && <p className="session-message" role="status">{message}</p>}
      {error && <p className="session-message backend-session-error" role="alert">{error}</p>}
      {loading ? <p className="empty-note">Loading accepted sessions…</p> : sessions.length === 0 ? <p className="empty-note">No accepted upcoming sessions yet. When a student accepts one of your requests, it will appear here.</p> : <div className="backend-session-list">{sessions.map((session) => {
        const id = session.publicId
        const state = verification[id]
        const busy = busyId === id
        const endStatus = state?.endLocation || 'NOT_STARTED'
        const opensAt = state?.endLocationOpensAt ? new Date(state.endLocationOpensAt).getTime() : 0
        const closesAt = state?.endLocationClosesAt ? new Date(state.endLocationClosesAt).getTime() : Infinity
        const canEnd = now >= opensAt && now < closesAt && endStatus !== 'VERIFIED' && endStatus !== 'WAITING_FOR_PARTNER'
        const role = session.direction === 'outgoing' ? 'Learner · +50 XP' : 'Teacher · +75 XP'
        return <article className="backend-session-card" key={id}>
          <div className="backend-session-card-head"><div><span className="section-kicker">WITH {session.participant?.name || 'CAMPUS PEER'}</span><h3>{asDate(session.startsAt)}</h3><p>{session.location} · {session.durationMinutes} minutes</p><span className="session-role-badge">Your role: {role}</span></div><span className={`manager-status status-${session.status.toLowerCase()}`}>{session.status.toLowerCase()}</span></div>
          {session.message && <p className="backend-session-intro">{session.message}</p>}
          <div className={`backend-end-location ${endStatus === 'VERIFIED' ? 'is-complete' : ''}`}>
            <div><strong>Confirm session end location</strong><small>{state ? endProgress(endStatus) : 'Loading location status…'}</small></div>
            {endStatus !== 'VERIFIED' && endStatus !== 'WAITING_FOR_PARTNER' && <div className="backend-location-action"><button className="button button-small" type="button" disabled={busy || !state || !canEnd} onClick={() => endSession(session)}>{busy ? 'Checking location…' : 'End session at my location'}</button>{opensAt > now && <small>Available from {asTime(state.endLocationOpensAt)}, the scheduled end time.</small>}{closesAt <= now && <small>The location confirmation period has ended.</small>}</div>}
            {endStatus === 'WAITING_FOR_PARTNER' && <button className="subtle-action" type="button" onClick={() => refresh()}>Refresh partner status ↻</button>}
          </div>
          <p className="backend-location-note">Your browser asks for your location when you accept and end a session. The server checks that each location is within 5 km of RNSIT; coordinates are not saved.</p>
        </article>
      })}</div>}

      {completedSessions.length > 0 && <div className="backend-feedback-list"><div><span className="section-kicker">SESSION COMPLETE</span><h3>Share your feedback</h3></div>{completedSessions.map((session) => {
        const id = session.publicId
        const status = feedback[id]
        const draft = drafts[id] || { rating: 5, comment: '', creditsToGive: 0 }
        return <article className="backend-feedback-card" key={id}>
          <div><strong>With {session.participant?.name || 'your campus peer'}</strong><small>{asDate(session.startsAt)}</small></div>
          {status?.submitted ? <p className="session-message" role="status">Feedback submitted. It will be shared after both students have sent theirs.</p> : <form onSubmit={(event) => { event.preventDefault(); void sendFeedback(session) }}>
            <label className="profile-field"><span>Session rating</span><select value={draft.rating} onChange={(event) => setDrafts((current) => ({ ...current, [id]: { ...draft, rating: event.target.value } }))}><option value="5">5 · Excellent</option><option value="4">4 · Great</option><option value="3">3 · Good</option><option value="2">2 · Could be better</option><option value="1">1 · Poor</option></select></label>
            <label className="profile-field"><span>Message (optional)</span><textarea maxLength={500} value={draft.comment} onChange={(event) => setDrafts((current) => ({ ...current, [id]: { ...draft, comment: event.target.value } }))} placeholder="Share what made the session helpful…" /></label>
            {session.direction === 'outgoing' && <label className="profile-field"><span>Thank your instructor with Recognition Credits</span><select value={draft.creditsToGive} onChange={(event) => setDrafts((current) => ({ ...current, [id]: { ...draft, creditsToGive: Number(event.target.value) } }))}><option value={0}>No credits</option>{Array.from({ length: Math.min(10, balance.credits) }, (_, index) => index + 1).map((amount) => <option key={amount} value={amount}>{amount} {amount === 1 ? 'credit' : 'credits'}</option>)}</select></label>}
            <button className="button button-small" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Send feedback'}</button>
          </form>}
        </article>
      })}</div>}
    </div>
  </section>
}
