import { useState } from 'react'
import SkillLevel from '../components/SkillLevel.jsx'
import { getStudentById, getUnlockedBadges, meetupSpots } from '../data/mockCampusData.js'
import { getRankInfo } from '../utils/xpSystem.js'

export default function StudentProfilePage({ studentId, user, navigate, onPropose }) {
  const student = getStudentById(studentId)
  const rankInfo = getRankInfo(student?.xp ?? 0)
  const badges = getUnlockedBadges(student?.completedSessions || 0)
  const [modalOpen, setModalOpen] = useState(false)
  const [offering, setOffering] = useState(user?.canTeach?.[0]?.name || '')
  const [spot, setSpot] = useState(meetupSpots[0])
  const [when, setWhen] = useState('')
  const [intro, setIntro] = useState('')
  const [message, setMessage] = useState('')

  if (!student) return <section className="app-page page-width not-found-page"><span className="section-kicker">STUDENT PROFILE</span><h1>We couldn't find that profile.</h1><button className="button" type="button" onClick={() => navigate('/explore')}>Back to Explore <span>↗</span></button></section>

  const submitProposal = (event) => {
    event.preventDefault()
    if (!user) { navigate('/auth?mode=signin'); return }
    onPropose({ id: `req-${Date.now()}`, direction: 'outgoing', studentId: student.id, studentName: student.name, offered: offering, requested: student.canTeach[0].name, status: 'waiting', spot, when, intro })
    setModalOpen(false)
    setMessage(`Your preview swap request to ${student.name} is ready in the dashboard.`)
  }

  return <section className="app-page page-width student-profile-page">
    <button type="button" className="subtle-action back-link" onClick={() => navigate('/explore')}>← Back to Explore</button>
    <div className="student-profile-hero dashboard-panel">
      <div className="student-profile-avatar"><span className={`avatar ${student.avatar}`}>{student.initial}</span></div>
      <div className="student-profile-title"><span className="section-kicker">RNSIT CAMPUS STUDENT</span><h1>{student.name} <span className="verified-campus-pill">✓ Verified RNSIT</span><span className="rank-pill" style={{ '--rank-accent': rankInfo.color }}>{rankInfo.rank}</span></h1><p>{student.bio}</p><div className="profile-stat-row"><span>⌖ {student.distanceKm?.toFixed(1) || '0.4'} km from campus</span><span>✳ {student.completedSessions} completed sessions</span><span>✦ {rankInfo.xp} XP</span><span>◷ Usually free: {student.availability || 'Flexible'}</span></div></div>
      <div className="student-profile-cta"><button className="button" type="button" onClick={() => { if (!user) navigate('/auth?mode=signin'); else setModalOpen(true) }}>Propose Skill Swap <span>↗</span></button></div>
    </div>
    {message && <p className="success-note" role="status">{message}</p>}
    <div className="student-profile-grid">
      <article className="dashboard-panel"><span className="section-kicker">READY TO SHARE</span><h2>Can Teach</h2><div className="student-skill-list">{student.canTeach.map((skill) => <div className="student-skill-card" key={skill.name}><span className="match-category">{skill.category}</span><h3>{skill.name}</h3><div className="skill-level-line"><span>{skill.level}</span><SkillLevel level={skill.level} /></div></div>)}</div></article>
      <article className="dashboard-panel"><span className="section-kicker">CURIOUS ABOUT</span><h2>Wants to Learn</h2><div className="student-skill-list">{student.wantsToLearn.map((skill) => <div className="student-skill-card" key={skill.name}><span className="match-category">{skill.category}</span><h3>{skill.name}</h3><div className="skill-level-line"><span>{skill.level}</span><SkillLevel level={skill.level} /></div></div>)}</div></article>
    </div>
    <article className="dashboard-panel public-feedback-panel"><div><span className="section-kicker">PEER NOTES</span><h2>Feedback from campus peers</h2></div><div className="feedback-tag-row">{student.feedbackTags?.length ? student.feedbackTags.map((tag) => <span className="praise-tag" key={tag}>{tag}</span>) : <small>No feedback tags yet.</small>}</div></article>
    <article className="dashboard-panel public-badges-panel"><div><span className="section-kicker">PROGRESSION</span><h2>{rankInfo.rank}</h2><p>{rankInfo.xp} XP · earned through confirmed sessions</p></div><div className="feedback-tag-row">{badges.length ? badges.map((badge) => <span className="progression-mini-badge" key={badge.id} title={badge.description}>{badge.mark} {badge.name}</span>) : <small>Badges unlock as sessions are completed.</small>}</div></article>

    {modalOpen && <div className="ks-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false) }}><form className="ks-modal propose-modal" onSubmit={submitProposal}>
      <div className="ks-modal-heading"><span className="section-kicker">START A SKILL SWAP</span><button type="button" className="profile-close" onClick={() => setModalOpen(false)} aria-label="Close proposal">×</button></div>
      <h2>Say hello to {student.name}.</h2><p className="profile-dialog-copy">Suggest what you can offer and choose a first meetup plan.</p>
      <label className="profile-field">Which skill can you offer?<select value={offering} onChange={(event) => setOffering(event.target.value)} required>{(user?.canTeach || []).map((skill) => <option key={skill.name} value={skill.name}>{skill.name}</option>)}</select></label>
      <label className="profile-field">RNSIT meetup spot<select value={spot} onChange={(event) => setSpot(event.target.value)}>{meetupSpots.map((place) => <option key={place}>{place}</option>)}</select></label>
      <label className="profile-field">Preferred day and time<input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} required /></label>
      <label className="profile-field">Short intro note<textarea value={intro} onChange={(event) => setIntro(event.target.value)} placeholder="Hi! I’d love to learn together…" maxLength={220} required /></label>
      {!user?.canTeach?.length && <p className="profile-form-message">Add a skill you can teach to your profile before proposing a swap.</p>}
      <p className="demo-info">Preview only. Both students agree on the session and any check-in happens within the 5 km RNSIT zone.</p>
      <button className="button profile-submit" type="submit" disabled={!user?.canTeach?.length}>Send swap proposal <span>↗</span></button>
    </form></div>}
  </section>
}
