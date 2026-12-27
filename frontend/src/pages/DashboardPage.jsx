import { useEffect, useState } from 'react'
import SkillLevel from '../components/SkillLevel.jsx'
import ProfileSkillsEditor from '../components/ProfileSkillsEditor.jsx'
import { initialSwapRequests, normalizeSkill, praiseTags } from '../data/mockCampusData.js'
import { getRankInfo, XP_PER_LEARNING_SESSION, XP_TEACHING_BONUS } from '../utils/xpSystem.js'
import { getSessionRequests, respondToSessionRequest } from '../services/sessionService.js'
import BackendSessionTracker from '../components/BackendSessionTracker.jsx'
import SessionChat from '../components/SessionChat.jsx'
import { getBrowserLocation } from '../utils/browserLocation.js'

const CAMPUS = { latitude: 12.90111, longitude: 77.51806 }
const distanceKm = (a, b) => {
  const radians = (value) => value * Math.PI / 180
  const dLat = radians(b.latitude - a.latitude)
  const dLon = radians(b.longitude - a.longitude)
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

function formatTimer(seconds) {
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export default function DashboardPage({ user, onUpdateUser, demoMode = false, backendMode = false, demoRequests = [], onUpdateDemoRequest, incomingRequests, setIncomingRequests, outgoingRequests }) {
  const [backendIncoming, setBackendIncoming] = useState([])
  const [backendOutgoing, setBackendOutgoing] = useState([])
  const [chatRequest, setChatRequest] = useState(null)
  const [requestsLoading, setRequestsLoading] = useState(false)
  const [requestsError, setRequestsError] = useState('')
  const [requestActionId, setRequestActionId] = useState('')
  const [backendCompletedCount, setBackendCompletedCount] = useState(0)
  const [receivedFeedback, setReceivedFeedback] = useState({ summary: { average: null, count: 0 }, results: [] })
  const [backendBalance, setBackendBalance] = useState({ credits: user.recognitionCredits ?? user.credits ?? 0, xp: user.xp ?? 0 })
  const requests = demoMode
    ? demoRequests.filter((request) => request.recipientId === user.id).map((request) => ({ ...request, studentName: request.requesterName || request.studentName }))
    : backendMode ? backendIncoming : incomingRequests
  const [location, setLocation] = useState(null)
  const [locationMessage, setLocationMessage] = useState('Check your location before starting a campus session.')
  const [sessionRole, setSessionRole] = useState('learner')
  const [session, setSession] = useState(null)
  const [seconds, setSeconds] = useState(0)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [creditsToAward, setCreditsToAward] = useState(5)
  const [bothParticipantsConfirmed, setBothParticipantsConfirmed] = useState(false)
  const [selectedPraise, setSelectedPraise] = useState([])
  const [sessionMessage, setSessionMessage] = useState('')
  const [editingSkills, setEditingSkills] = useState(false)
  const credits = backendMode ? backendBalance.credits : (user.recognitionCredits ?? user.credits ?? 15)
  const xp = backendMode ? backendBalance.xp : (user.xp ?? 0)
  const rankInfo = getRankInfo(xp)
  const withinZone = location?.distance <= 5

  useEffect(() => {
    if (!backendMode || demoMode) {
      setRequestsLoading(false)
      setRequestsError('')
      return undefined
    }
    let active = true
    setRequestsLoading(true)
    setRequestsError('')
    let fetching = false
    const refreshRequests = async (initial = false) => {
      if (fetching) return
      fetching = true
      try {
        const [incoming, outgoing] = await Promise.all([getSessionRequests('incoming'), getSessionRequests('outgoing')])
        if (!active) return
        setBackendIncoming(incoming)
        setBackendOutgoing(outgoing)
      } catch (error) {
        if (active && initial) setRequestsError(error.message || 'Could not load session requests.')
      } finally {
        fetching = false
        if (active && initial) setRequestsLoading(false)
      }
    }
    void refreshRequests(true)
    const onFocus = () => { if (document.visibilityState === 'visible') void refreshRequests() }
    const timer = window.setInterval(onFocus, 30000)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [backendMode, demoMode, user.id])

  useEffect(() => {
    if (!session) return undefined
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - session.startedAt) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [session])

  const checkLocation = () => {
    if (!navigator.geolocation) { setLocationMessage('Location is unavailable in this browser. Use the campus demo location below.'); return }
    setLocationMessage('Checking your location…')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const distance = distanceKm(CAMPUS, { latitude: coords.latitude, longitude: coords.longitude })
      setLocation({ distance, mock: false })
      setLocationMessage(distance <= 5 ? `Inside the 5 km RNSIT zone · ${distance.toFixed(2)} km from campus.` : `Outside the 5 km RNSIT zone · ${distance.toFixed(2)} km from campus.`)
    }, () => setLocationMessage('Could not read your position. Use the campus demo location for this preview.'), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 })
  }

  const useMockLocation = () => { setLocation({ distance: 0.4, mock: true }); setLocationMessage('Demo campus location active · 0.4 km from RNSIT.') }
  const startSession = () => {
    setSessionMessage('')
    if (!withinZone) { setSessionMessage('Confirm that you are inside the 5 km campus zone first.'); return }
    setSession({ role: sessionRole, startedAt: Date.now() })
    setSeconds(0)
  }
  const checkOut = async () => {
    setSessionMessage('Checking your location…')
    try {
      const currentLocation = location?.mock ? null : await getBrowserLocation()
      const distance = location?.mock ? location.distance : distanceKm(CAMPUS, currentLocation)
      setLocation({ distance, mock: Boolean(location?.mock) })
      if (distance > 5) { setSessionMessage(`You are ${distance.toFixed(2)} km from RNSIT. End the session within 5 km of campus.`); return }
    } catch (error) {
      setSessionMessage(error.message || 'Could not check your current location.')
      return
    }
    setCreditsToAward(session.role === 'learner' ? Math.min(5, credits) : 0)
    setBothParticipantsConfirmed(false)
    setFeedbackOpen(true)
  }
  const saveFeedback = (event) => {
    event.preventDefault()
    if (!bothParticipantsConfirmed) { setSessionMessage('Both students must confirm that the session is complete.'); return }
    const award = session?.role === 'learner' ? Math.max(0, Math.min(10, Number(creditsToAward) || 0, credits)) : 0
    const xpEarned = session?.role === 'teacher' ? XP_PER_LEARNING_SESSION + XP_TEACHING_BONUS : XP_PER_LEARNING_SESSION
    onUpdateUser({
      ...user,
      recognitionCredits: credits - award,
      credits: credits - award,
      completedSessions: (user.completedSessions || 0) + 1,
      xp: xp + xpEarned,
      xpHistory: [{ id: `xp-${Date.now()}`, amount: xpEarned, reason: session?.role === 'teacher' ? 'Confirmed session completed · teaching bonus' : 'Confirmed session completed · learner', createdAt: new Date().toISOString() }, ...(user.xpHistory || [])].slice(0, 20),
      feedbackTags: [...new Set([...(user.feedbackTags || []), ...selectedPraise])],
    })
    setFeedbackOpen(false)
    setSessionMessage(award ? `Session checked out. +${xpEarned} XP earned! You gave ${award} Recognition Credits as peer feedback.` : session?.role === 'teacher' ? `Session checked out. +${xpEarned} XP earned! Recognition Credits are awarded by the learner.` : `Session checked out. +${xpEarned} XP earned! Your feedback tags were saved; no Recognition Credits were given.`)
    setSession(null)
    setSelectedPraise([])
  }

  const saveSkills = ({ canTeach, wantsToLearn }) => {
    onUpdateUser({ ...user, canTeach, wantsToLearn })
    setEditingSkills(false)
  }

  const updateRequest = async (id, status) => {
    if (demoMode) {
      if (status === 'accepted') {
        try {
          const point = location?.mock ? CAMPUS : await getBrowserLocation()
          const distance = distanceKm(CAMPUS, point)
          setLocation({ distance, mock: Boolean(location?.mock) })
          if (distance > 5) { setRequestsError('You need to be within 5 km of RNSIT to accept this session.'); return }
        } catch (error) {
          setRequestsError(error.message || 'Could not check your current location.')
          return
        }
      }
      onUpdateDemoRequest?.(id, status)
    }
    else if (backendMode) {
      const action = status === 'accepted' ? 'accept' : 'decline'
      setRequestActionId(id)
      setRequestsError('')
      try {
        const point = action === 'accept' ? await getBrowserLocation() : undefined
        await respondToSessionRequest(id, action, point)
        const [incoming, outgoing] = await Promise.all([getSessionRequests('incoming'), getSessionRequests('outgoing')])
        setBackendIncoming(incoming)
        setBackendOutgoing(outgoing)
      } catch (error) {
        setRequestsError(error.message || 'Could not update that request.')
      } finally {
        setRequestActionId('')
      }
    }
    else setIncomingRequests((current) => current.map((request) => request.id === id ? { ...request, status } : request))
  }
  const cancelRequest = async (id) => {
    if (!window.confirm('Cancel this session? Both students will see that it was cancelled.')) return
    setRequestActionId(id)
    setRequestsError('')
    try {
      await respondToSessionRequest(id, 'cancel')
      const [incoming, outgoing] = await Promise.all([getSessionRequests('incoming'), getSessionRequests('outgoing')])
      setBackendIncoming(incoming)
      setBackendOutgoing(outgoing)
    } catch (error) {
      setRequestsError(error.message || 'Could not cancel that session.')
    } finally {
      setRequestActionId('')
    }
  }
  const isTwoWayMatch = (request) => user.wantsToLearn?.some((skill) => normalizeSkill(skill.name) === normalizeSkill(request.offered))
  const pendingRequests = requests.filter((request) => request.status?.toLowerCase() === 'pending')
  const newRequestCount = pendingRequests.filter((request) => request.isDemoNotification).length
  const outgoing = demoMode
    ? demoRequests.filter((request) => request.requesterId === user.id).map((request) => ({ ...request, studentName: request.recipientName || request.studentName }))
    : backendMode ? backendOutgoing : [...initialSwapRequests.filter((request) => request.direction === 'outgoing'), ...outgoingRequests]

  const requestName = (request) => request.studentName || request.participant?.name || 'Campus student'
  const requestWhen = (request) => request.when || (request.date && request.startTime ? `${request.date} · ${request.startTime}` : '')
  const requestRevision = [...backendIncoming, ...backendOutgoing]
    .filter((request) => request.status === 'ACCEPTED' || request.status === 'COMPLETED')
    .map((request) => `${request.publicId}:${request.status}`).sort().join('|')

  return <section className="app-page page-width dashboard-page">
    <div className="page-intro dashboard-intro"><span className="section-kicker">YOUR KALASETU SPACE</span><h1>Good to see you, {user.name}.</h1><p>Keep your skills current, manage swaps, and track campus sessions.</p></div>
    {demoMode && newRequestCount > 0 && <button className="demo-inbox-alert" type="button" onClick={() => document.getElementById('swap-requests')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><span className="demo-inbox-alert-icon" aria-hidden="true">↗</span><span><strong>{newRequestCount} new request{newRequestCount === 1 ? '' : 's'} for {user.name}</strong><small>Another demo student sent a skill swap proposal.</small></span><span className="demo-inbox-alert-action">View inbox ↓</span></button>}
    <div className="dashboard-top-grid">
      <article className="dashboard-panel profile-summary-panel">
        <div className="dashboard-panel-heading"><div><span className="section-kicker">STUDENT PROFILE</span><h2>{user.name}</h2></div><span className="verified-campus-pill">{user.verified ? '✓ RNSIT verified' : '◷ Email verification pending'}</span></div>
        <p className="student-bio">{user.bio}</p>
        <div className="dashboard-metrics-row">
          <div className="credits-display"><span className="credits-orb">✳</span><span><strong>{credits}</strong><small>Recognition Credits</small></span><p>Peer feedback points only — not money or a booking fee.</p></div>
          <div className="dashboard-xp-card" style={{ '--rank-accent': rankInfo.color }}>
            <div className="dashboard-xp-top"><span className="dashboard-rank-pill">{rankInfo.rank}</span><span className="dashboard-xp-total">{rankInfo.xp} XP</span></div>
            <div className="dashboard-xp-threshold">{rankInfo.nextXp === null ? <strong>Max Rank Reached</strong> : <><strong>{rankInfo.xp} / {rankInfo.nextXp} XP</strong><small>to next rank</small></>}</div>
            <div className="dashboard-xp-progress" role="progressbar" aria-label="Campus rank progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(rankInfo.progress)}><span style={{ width: `${rankInfo.progress}%` }} /></div>
            <small className="dashboard-xp-caption">Earned automatically from confirmed 5 km sessions</small>
          </div>
        </div>
        <div className="profile-skills-columns">
          <div><span className="match-label">CAN TEACH</span>{user.canTeach.map((skill, index) => <div className="profile-skill-line" key={`${skill.name}-${index}`}><strong>{skill.name}</strong><small>{skill.category} · {skill.level}</small><SkillLevel level={skill.level} /></div>)}</div>
          <div><span className="match-label">WANT TO LEARN</span>{user.wantsToLearn.map((skill, index) => <div className="profile-skill-line" key={`${skill.name}-${index}`}><strong>{skill.name}</strong><small>{skill.category} · {skill.level}</small><SkillLevel level={skill.level} /></div>)}</div>
        </div>
        {editingSkills ? <ProfileSkillsEditor canTeach={user.canTeach} wantsToLearn={user.wantsToLearn} onSave={saveSkills} onCancel={() => setEditingSkills(false)} /> : <button className="subtle-action" type="button" onClick={() => setEditingSkills(true)}>Edit my skills</button>}
      </article>
      <article className="dashboard-panel recognition-panel"><span className="section-kicker">COMMUNITY RECOGNITION</span><strong className="recognition-count">{backendMode ? backendCompletedCount : (user.completedSessions || 0)}</strong><h3>Sessions completed</h3><div className="feedback-tag-row">{backendMode
          ? (receivedFeedback.results.length
            ? <>{receivedFeedback.summary.average !== null && <span className="praise-tag">★ {receivedFeedback.summary.average} average · {receivedFeedback.summary.count} {receivedFeedback.summary.count === 1 ? 'review' : 'reviews'}</span>}{receivedFeedback.results.filter((entry) => entry.comment).map((entry, index) => <span className="praise-tag" key={`${entry.createdAt}-${index}`} title={entry.comment}>{entry.comment.length > 60 ? `${entry.comment.slice(0, 57)}…` : entry.comment}</span>)}</>
            : <small>Feedback from your peers shows here once both of you have sent yours.</small>)
          : ((user.feedbackTags || []).length ? user.feedbackTags.map((tag) => <span className="praise-tag" key={tag}>{tag}</span>) : <small>Your peer feedback tags will show here.</small>)}</div><button className="text-link" type="button" onClick={() => document.getElementById('session-tracker')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Go to session tracker ↓</button></article>
    </div>

    <section className="dashboard-section" id="swap-requests"><div className="section-heading"><div><span className="section-kicker">MAKE A GOOD SWAP</span><h2>Swap Requests Manager</h2></div><span className="request-count-pill">{pendingRequests.length} waiting</span></div>
      {(backendMode || demoMode) && requestsError && <p className="session-message" role="alert">{requestsError}</p>}
      <div className="request-manager-grid">
        <div className="dashboard-panel request-list-panel"><h3>Incoming</h3>{backendMode && requestsLoading ? <p className="empty-note">Loading your requests…</p> : requests.length ? requests.map((request) => { const id = request.publicId || request.id; const status = request.status?.toLowerCase() || 'pending'; return <article className="manager-request" key={id}><div className="manager-request-person"><strong>{requestName(request)}</strong>{!backendMode && isTwoWayMatch(request) && <span className="two-way-match-pill">2-Way Match</span>}<p>{backendMode ? (request.message || 'Sent you a campus session request.') : <>Can teach <b>{request.offered}</b> · wants to learn <b>{request.requested}</b></>}</p>{(requestWhen(request) || request.location || request.spot) && <small className="manager-request-details">{[requestWhen(request), request.location || request.spot].filter(Boolean).join(' · ')}</small>}</div><span className={`manager-status status-${status}`}>{request.isDemoNotification ? 'New · ' : ''}{status}</span>{status === 'pending' && <div className="manager-actions"><button className="button button-small" type="button" disabled={requestActionId === id} onClick={() => updateRequest(id, 'accepted')}>{requestActionId === id ? 'Saving…' : 'Accept'}</button><button className="subtle-action" type="button" disabled={requestActionId === id} onClick={() => updateRequest(id, 'declined')}>Decline</button></div>}{backendMode && status === 'accepted' && <div className="manager-actions"><button className="subtle-action" type="button" onClick={() => setChatRequest(request)}>Session chat</button><button className="subtle-action" type="button" disabled={requestActionId === id} onClick={() => cancelRequest(id)}>{requestActionId === id ? 'Cancelling…' : 'Cancel session'}</button></div>}</article> }) : <p className="empty-note">No incoming requests yet.</p>}</div>
        <div className="dashboard-panel request-list-panel"><h3>Outgoing</h3>{backendMode && requestsLoading ? <p className="empty-note">Loading your requests…</p> : outgoing.length ? outgoing.map((request) => { const id = request.publicId || request.id; const status = request.status?.toLowerCase() || 'pending'; return <article className="manager-request" key={id}><div><strong>{requestName(request)}</strong><p>{backendMode ? (request.message || 'Your campus session request.') : <>You offer <b>{request.offered}</b> · you want <b>{request.requested}</b></>}</p>{(requestWhen(request) || request.location || request.spot) && <small className="manager-request-details">{[requestWhen(request), request.location || request.spot].filter(Boolean).join(' · ')}</small>}</div><span className={`manager-status status-${status}`}>{status}</span>{backendMode && (status === 'pending' || status === 'accepted') && <div className="manager-actions">{status === 'accepted' && <button className="subtle-action" type="button" onClick={() => setChatRequest(request)}>Session chat</button>}<button className="subtle-action" type="button" disabled={requestActionId === id} onClick={() => cancelRequest(id)}>{requestActionId === id ? 'Cancelling…' : status === 'accepted' ? 'Cancel session' : 'Cancel request'}</button></div>}</article> }) : <p className="empty-note">No outgoing requests yet.</p>}</div>
      </div>
    </section>

    {chatRequest && <SessionChat key={chatRequest.publicId} session={chatRequest} onClose={() => setChatRequest(null)} />}
    {backendMode ? <BackendSessionTracker requestRevision={requestRevision} onBalanceChange={setBackendBalance} onCompletedCountChange={setBackendCompletedCount} onReceivedFeedbackChange={setReceivedFeedback} /> : <section className="dashboard-section" id="session-tracker"><div className="section-heading"><div><span className="section-kicker">LOCAL SESSION PREVIEW</span><h2>Live 5 km Session Tracker</h2><p className="matches-subtitle">A demo flow for campus location checks, session timing, and peer feedback.</p></div><span className="zone-chip"><span /> RNSIT campus zone</span></div>
      <div className="dashboard-panel session-tracker-panel">
        <div className="session-tracker-step"><span className={`tracker-step-index ${location ? 'is-done' : ''}`}>01</span><div><h3>Confirm you're near campus</h3><p>{locationMessage}</p></div><div className="tracker-actions"><button className="button button-small" type="button" onClick={checkLocation}>Check my location</button><button className="subtle-action" type="button" onClick={useMockLocation}>Use demo campus location</button></div></div>
        <div className="session-tracker-step"><span className={`tracker-step-index ${session ? 'is-done' : ''}`}>02</span><div><h3>{session ? 'Session in progress' : 'Start your campus session'}</h3><p>{session ? 'When you finish, check your current location again to end the session.' : 'Confirm your location is inside the 5 km campus zone, then start the preview.'}</p></div>
          {!session ? <div className="session-checkin-controls"><div className="session-role-picker" role="group" aria-label="Your role in this session"><button type="button" className={sessionRole === 'learner' ? 'is-active' : ''} aria-pressed={sessionRole === 'learner'} onClick={() => setSessionRole('learner')}>I’m learning <small>+50 XP</small></button><button type="button" className={sessionRole === 'teacher' ? 'is-active' : ''} aria-pressed={sessionRole === 'teacher'} onClick={() => setSessionRole('teacher')}>I’m teaching <small>+75 XP</small></button></div><button className="button button-small" type="button" onClick={startSession} disabled={!withinZone}>Start demo session</button></div> : <div className="active-session-clock"><strong>{formatTimer(seconds)}</strong><span>{session.role === 'teacher' ? 'Teaching session · +75 XP on completion' : 'Learning session · +50 XP on completion'}</span><button className="button button-small" type="button" onClick={checkOut}>End session</button></div>}
        </div>
        {sessionMessage && <p className="session-message" role="status">{sessionMessage}</p>}
        {!withinZone && <p className="session-location-warning">Starting and ending the demo session require a current location inside 5 km of campus.</p>}
      </div>
    </section>}


    {feedbackOpen && <div className="ks-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFeedbackOpen(false) }}><form className="ks-modal" onSubmit={saveFeedback}>
      <div className="ks-modal-heading"><span className="section-kicker">SESSION COMPLETE</span><button type="button" className="profile-close" onClick={() => setFeedbackOpen(false)} aria-label="Close feedback">×</button></div>
      <h2>{session?.role === 'learner' ? 'Share your feedback.' : 'Confirm your session.'}</h2><p className="profile-dialog-copy">{session?.role === 'learner' ? 'Recognition Credits are learner-given peer feedback points, not money.' : 'Your XP is awarded automatically. The learner gives Recognition Credits separately as peer feedback.'}</p>
      <div className="checkout-xp-preview" role="status"><span>✦</span><strong>+{session?.role === 'teacher' ? XP_PER_LEARNING_SESSION + XP_TEACHING_BONUS : XP_PER_LEARNING_SESSION} XP</strong><small>{session?.role === 'teacher' ? 'Includes your teaching bonus' : 'Learner session completion'}</small></div>
      {session?.role === 'learner' && <><label className="profile-field">Recognition Credits to give <input type="number" min="0" max={Math.min(10, credits)} value={creditsToAward} onChange={(event) => setCreditsToAward(event.target.value)} required /><small>Available: {credits} recognition credits. You can save feedback with 0 credits.</small></label><span className="match-label">PRAISE TAGS</span><div className="praise-picker">{praiseTags.map((tag) => <button key={tag} type="button" className={`praise-tag ${selectedPraise.includes(tag) ? 'is-selected' : ''}`} onClick={() => setSelectedPraise((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])}>{tag}</button>)}</div></>}
      <label className="checkout-confirm-row"><input type="checkbox" checked={bothParticipantsConfirmed} onChange={(event) => setBothParticipantsConfirmed(event.target.checked)} required /><span>Both participants confirm the session was completed.</span></label>
      <button className="button profile-submit" type="submit">{session?.role === 'learner' ? 'Save session feedback' : 'Confirm session checkout'} <span>↗</span></button>
    </form></div>}
  </section>
}
