import { useEffect, useState } from 'react'
import SkillLevel from '../components/SkillLevel.jsx'
import ProfileSkillsEditor from '../components/ProfileSkillsEditor.jsx'
import { initialSwapRequests, normalizeSkill, praiseTags } from '../data/mockCampusData.js'
import { getRankInfo, XP_PER_LEARNING_SESSION, XP_TEACHING_BONUS } from '../utils/xpSystem.js'

const CAMPUS = { latitude: 12.90179, longitude: 77.51838 }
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

export default function DashboardPage({ user, onUpdateUser, demoMode = false, demoRequests = [], onUpdateDemoRequest, incomingRequests, setIncomingRequests, outgoingRequests }) {
  const requests = demoMode
    ? demoRequests.filter((request) => request.recipientId === user.id).map((request) => ({ ...request, studentName: request.requesterName || request.studentName }))
    : incomingRequests
  const [location, setLocation] = useState(null)
  const [locationMessage, setLocationMessage] = useState('Check your location before starting a campus session.')
  const [generatedCode, setGeneratedCode] = useState('')
  const [enteredCode, setEnteredCode] = useState('')
  const [sessionRole, setSessionRole] = useState('learner')
  const [session, setSession] = useState(null)
  const [seconds, setSeconds] = useState(0)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [creditsToAward, setCreditsToAward] = useState(5)
  const [bothParticipantsConfirmed, setBothParticipantsConfirmed] = useState(false)
  const [selectedPraise, setSelectedPraise] = useState([])
  const [sessionMessage, setSessionMessage] = useState('')
  const [editingSkills, setEditingSkills] = useState(false)
  const credits = user.recognitionCredits ?? user.credits ?? 15
  const xp = user.xp ?? 0
  const rankInfo = getRankInfo(xp)
  const withinZone = location?.distance <= 5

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
  const generateCode = () => {
    const code = String(Math.floor(1000 + Math.random() * 9000))
    setGeneratedCode(code)
    setEnteredCode(code)
    setSessionMessage('Demo session code created. Both students would use this same code.')
  }
  const startSession = () => {
    setSessionMessage('')
    if (!withinZone) { setSessionMessage('Confirm that you are inside the 5 km campus zone first.'); return }
    if (!/^\d{4}$/.test(enteredCode) || !generatedCode || enteredCode !== generatedCode) { setSessionMessage('Enter the same 4-digit code created for this session.'); return }
    setSession({ code: enteredCode, role: sessionRole, startedAt: Date.now() })
    setSeconds(0)
  }
  const checkOut = () => {
    if (!withinZone) { setSessionMessage('Check-out is available after returning inside the 5 km campus zone.'); return }
    if (enteredCode !== session.code) { setSessionMessage('Use the same 4-digit code you used to check in.'); return }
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
    setGeneratedCode('')
    setEnteredCode('')
    setSelectedPraise([])
  }

  const saveSkills = ({ canTeach, wantsToLearn }) => {
    onUpdateUser({ ...user, canTeach, wantsToLearn })
    setEditingSkills(false)
  }

  const updateRequest = (id, status) => {
    if (demoMode) onUpdateDemoRequest?.(id, status)
    else setIncomingRequests((current) => current.map((request) => request.id === id ? { ...request, status } : request))
  }
  const isTwoWayMatch = (request) => user.wantsToLearn?.some((skill) => normalizeSkill(skill.name) === normalizeSkill(request.offered))
  const pendingRequests = requests.filter((request) => request.status === 'pending')
  const newRequestCount = pendingRequests.filter((request) => request.isDemoNotification).length
  const outgoing = demoMode
    ? demoRequests.filter((request) => request.requesterId === user.id).map((request) => ({ ...request, studentName: request.recipientName || request.studentName }))
    : [...initialSwapRequests.filter((request) => request.direction === 'outgoing'), ...outgoingRequests]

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
      <article className="dashboard-panel recognition-panel"><span className="section-kicker">COMMUNITY RECOGNITION</span><strong className="recognition-count">{user.completedSessions || 0}</strong><h3>Sessions completed</h3><div className="feedback-tag-row">{(user.feedbackTags || []).length ? user.feedbackTags.map((tag) => <span className="praise-tag" key={tag}>{tag}</span>) : <small>Your peer feedback tags will show here.</small>}</div><button className="text-link" type="button" onClick={() => document.getElementById('session-tracker')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Go to session tracker ↓</button></article>
    </div>

    <section className="dashboard-section" id="swap-requests"><div className="section-heading"><div><span className="section-kicker">MAKE A GOOD SWAP</span><h2>Swap Requests Manager</h2></div><span className="request-count-pill">{pendingRequests.length} waiting</span></div>
      <div className="request-manager-grid">
        <div className="dashboard-panel request-list-panel"><h3>Incoming</h3>{requests.length ? requests.map((request) => <article className="manager-request" key={request.id}><div className="manager-request-person"><strong>{request.studentName}</strong>{isTwoWayMatch(request) && <span className="two-way-match-pill">2-Way Match</span>}<p>Can teach <b>{request.offered}</b> · wants to learn <b>{request.requested}</b></p>{request.when && <small className="manager-request-details">{request.when}{request.spot ? ` · ${request.spot}` : ''}</small>}</div><span className={`manager-status status-${request.status}`}>{request.isDemoNotification ? 'New · ' : ''}{request.status}</span>{request.status === 'pending' && <div className="manager-actions"><button className="button button-small" type="button" onClick={() => updateRequest(request.id, 'accepted')}>Accept</button><button className="subtle-action" type="button" onClick={() => updateRequest(request.id, 'declined')}>Decline</button></div>}</article>) : <p className="empty-note">No incoming requests yet.</p>}</div>
        <div className="dashboard-panel request-list-panel"><h3>Outgoing</h3>{outgoing.length ? outgoing.map((request) => <article className="manager-request" key={request.id}><div><strong>{request.studentName}</strong><p>You offer <b>{request.offered}</b> · you want <b>{request.requested}</b></p>{request.when && <small className="manager-request-details">{request.when}{request.spot ? ` · ${request.spot}` : ''}</small>}</div><span className={`manager-status status-${request.status}`}>{request.status}</span></article>) : <p className="empty-note">No outgoing requests yet.</p>}</div>
      </div>
    </section>

    <section className="dashboard-section" id="session-tracker"><div className="section-heading"><div><span className="section-kicker">LOCAL SESSION PREVIEW</span><h2>Live 5 km Session Tracker</h2><p className="matches-subtitle">A demo flow for campus check-in, timer, check-out, and peer feedback.</p></div><span className="zone-chip"><span /> RNSIT campus zone</span></div>
      <div className="dashboard-panel session-tracker-panel">
        <div className="session-tracker-step"><span className={`tracker-step-index ${location ? 'is-done' : ''}`}>01</span><div><h3>Confirm you're near campus</h3><p>{locationMessage}</p></div><div className="tracker-actions"><button className="button button-small" type="button" onClick={checkLocation}>Check my location</button><button className="subtle-action" type="button" onClick={useMockLocation}>Use demo campus location</button></div></div>
        <div className="session-tracker-step"><span className={`tracker-step-index ${generatedCode ? 'is-done' : ''}`}>02</span><div><h3>{session ? 'Session in progress' : 'Check in with your session code'}</h3><p>{session ? 'Both students have checked in. Use the same code when you return to check out.' : 'Generate a preview code or enter the code shared for your session.'}</p></div>
          {!session ? <div className="session-checkin-controls"><div className="session-role-picker" role="group" aria-label="Your role in this session"><button type="button" className={sessionRole === 'learner' ? 'is-active' : ''} aria-pressed={sessionRole === 'learner'} onClick={() => setSessionRole('learner')}>I’m learning <small>+50 XP</small></button><button type="button" className={sessionRole === 'teacher' ? 'is-active' : ''} aria-pressed={sessionRole === 'teacher'} onClick={() => setSessionRole('teacher')}>I’m teaching <small>+75 XP</small></button></div><div className="code-entry-row"><button className="subtle-action" type="button" onClick={generateCode}>Generate demo code</button><label className="profile-field"><span className="sr-only">Four digit session code</span><input inputMode="numeric" maxLength={4} pattern="[0-9]{4}" placeholder="4-digit code" value={enteredCode} onChange={(event) => setEnteredCode(event.target.value.replace(/\D/g, '').slice(0, 4))} /></label><button className="button button-small" type="button" onClick={startSession} disabled={!withinZone}>Check in</button></div></div> : <div className="active-session-clock"><strong>{formatTimer(seconds)}</strong><span>{session.role === 'teacher' ? 'Teaching session · +75 XP on completion' : 'Learning session · +50 XP on completion'}</span><label className="profile-field"><span className="sr-only">Re-enter session code to check out</span><input inputMode="numeric" maxLength={4} placeholder="Re-enter same code" value={enteredCode} onChange={(event) => setEnteredCode(event.target.value.replace(/\D/g, '').slice(0, 4))} /></label><button className="button button-small" type="button" onClick={checkOut}>Check out</button></div>}
        </div>
        {generatedCode && <p className="generated-code-note">Demo session code: <strong>{generatedCode}</strong> <span>Use this same code at check-in and check-out.</span></p>}
        {sessionMessage && <p className="session-message" role="status">{sessionMessage}</p>}
        {!withinZone && <p className="session-location-warning">The check-in and check-out actions stay locked until the location check is inside 5 km.</p>}
      </div>
    </section>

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
