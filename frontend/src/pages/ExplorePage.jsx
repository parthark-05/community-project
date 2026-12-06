import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import SkillLevel from '../components/SkillLevel.jsx'
import { initialOpenRequests, sampleStudents, skillCategories, normalizeSkill } from '../data/mockCampusData.js'
import { getRankInfo } from '../utils/xpSystem.js'

function isMutualSwap(user, student) {
  if (!user?.canTeach?.length || !user?.wantsToLearn?.length) return false
  const userTeachesMatchesTheirLearn = user.canTeach.some((offered) => student.wantsToLearn.some((wanted) => normalizeSkill(offered.name) === normalizeSkill(wanted.name)))
  const theirTeachMatchesUserLearn = student.canTeach.some((offered) => user.wantsToLearn.some((wanted) => normalizeSkill(offered.name) === normalizeSkill(wanted.name)))
  return userTeachesMatchesTheirLearn && theirTeachMatchesUserLearn
}

export default function ExplorePage({ user, navigate, openRequests, setOpenRequests }) {
  const [tab, setTab] = useState('mutual')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All skills')
  const [level, setLevel] = useState('Any level')
  const [composing, setComposing] = useState(false)
  const [requestText, setRequestText] = useState('')
  const [requestCategory, setRequestCategory] = useState(skillCategories[0].name)
  const [requestWhen, setRequestWhen] = useState('Flexible')
  const [notice, setNotice] = useState('')

  const visibleStudents = useMemo(() => sampleStudents.filter((student) => {
    if (tab === 'mutual' && !isMutualSwap(user, student)) return false
    if (category !== 'All skills' && !student.canTeach.some((skill) => skill.category === category || skill.name === category) && !student.wantsToLearn.some((skill) => skill.category === category || skill.name === category)) return false
    if (level !== 'Any level' && !student.canTeach.some((skill) => skill.level === level)) return false
    const searchable = `${student.name} ${student.bio} ${student.canTeach.map((skill) => skill.name).join(' ')} ${student.wantsToLearn.map((skill) => skill.name).join(' ')}`.toLowerCase()
    return searchable.includes(search.trim().toLowerCase())
  }), [tab, user, category, level, search])

  const postRequest = (event) => {
    event.preventDefault()
    if (!requestText.trim()) return
    setOpenRequests((current) => [{ id: `open-${Date.now()}`, studentName: user?.name || 'You', studentId: user?.id || '', text: requestText.trim(), category: requestCategory, when: requestWhen }, ...current])
    setRequestText('')
    setComposing(false)
    setNotice('Your request is visible in this local preview.')
  }

  return <section className="app-page page-width explore-page">
    <div className="page-intro"><span className="section-kicker">EXPLORE THE RNSIT COMMUNITY</span><h1>Find a skill worth sharing.</h1><p>Discover campus peers, compare levels, and start with a shared interest.</p></div>
    <div className="explore-tabs" role="tablist" aria-label="Match type">
      <button type="button" role="tab" aria-selected={tab === 'mutual'} className={tab === 'mutual' ? 'is-active' : ''} onClick={() => setTab('mutual')}>Mutual 2-Way Swaps <span>↔</span></button>
      <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'is-active' : ''} onClick={() => setTab('all')}>All Campus Skills</button>
    </div>
    {tab === 'mutual' && !user && <div className="demo-info">Turn on Demo Mode in the navbar to see a sample mutual match.</div>}
    <div className="explore-filters">
      <label className="skill-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people or skills" aria-label="Search people or skills" /></label>
      <label className="profile-field"><span className="sr-only">Category</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option>All skills</option>{skillCategories.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
      <label className="profile-field"><span className="sr-only">Skill level</span><select value={level} onChange={(event) => setLevel(event.target.value)}><option>Any level</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
      <span className="zone-chip"><span /> Within 5 km of RNSIT</span>
    </div>
    <div className="match-grid explore-match-grid">
      <AnimatePresence mode="popLayout">
        {visibleStudents.map((student) => { const rankInfo = getRankInfo(student.xp); return <motion.article className={`match-card explore-student-card match-${student.canTeach[0].category.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={student.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .96 }} transition={{ duration: .22 }}>
          {isMutualSwap(user, student) && <span className="perfect-swap-badge">✦ Perfect 2-Way Swap</span>}
          <div className="match-card-top"><span className={`avatar ${student.avatar}`}>{student.initial}</span><span className="match-distance">⌖ {student.distanceKm.toFixed(1)} km · Within 5 km</span></div>
          <div className="match-person"><h3>{student.name} <span className="verified-mark" title="RNSIT campus email">✓</span><span className="explore-rank-pill" style={{ '--rank-accent': rankInfo.color }}>{rankInfo.rank}</span></h3><span>{student.availability}</span></div>
          <div className="match-skill"><span className="match-label">CAN TEACH</span><strong>{student.canTeach[0].name}</strong><span className="match-level">{student.canTeach[0].level}</span><SkillLevel level={student.canTeach[0].level} /></div>
          <div className="match-skill wants"><span className="match-label">WANTS TO LEARN</span><strong>{student.wantsToLearn[0].name}</strong><span className="match-level">{student.wantsToLearn[0].level}</span></div>
          <span className="match-category">{student.canTeach[0].category}</span>
          <button className="match-card-action" type="button" onClick={() => navigate(`/student/${student.id}`)}>View exchange <span>↗</span></button>
        </motion.article>})}
      </AnimatePresence>
      {visibleStudents.length === 0 && <div className="empty-matches"><span>✳</span><h3>{tab === 'mutual' ? 'No mutual swaps match these filters' : 'No skills found'}</h3><p>Try another category or browse all campus skills.</p><button type="button" className="text-link" onClick={() => { setTab('all'); setCategory('All skills'); setLevel('Any level'); setSearch('') }}>Show all campus skills ↗</button></div>}
    </div>

    <section className="open-requests-section">
      <div className="section-heading"><div><span className="section-kicker">QUICK CAMPUS REQUESTS</span><h2>Open Campus Requests</h2><p className="matches-subtitle">Short skill asks from nearby students.</p></div><button className="button button-small" type="button" onClick={() => setComposing((open) => !open)}>{composing ? 'Cancel' : 'Post a request'} <span>＋</span></button></div>
      {notice && <p className="success-note" role="status">{notice}</p>}
      {composing && <form className="request-compose-card" onSubmit={postRequest}>
        <label className="profile-field">What would you like to learn or share?<textarea value={requestText} onChange={(event) => setRequestText(event.target.value)} placeholder="Free after 4 PM near RNSIT Canteen to learn basic Premiere Pro — can teach acoustic guitar." maxLength={180} required /></label>
        <label className="profile-field">Category<select value={requestCategory} onChange={(event) => setRequestCategory(event.target.value)}>{skillCategories.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
        <label className="profile-field">When<select value={requestWhen} onChange={(event) => setRequestWhen(event.target.value)}><option>Flexible</option><option>Today · after 4 PM</option><option>Weekday evenings</option><option>This weekend</option></select></label>
        <button className="button" type="submit">Post campus request ↗</button>
      </form>}
      <div className="open-request-list">{openRequests.map((request) => <article className="open-request-card" key={request.id}>
        <div className="open-request-top"><span className="match-category">{request.category}</span><small>{request.when}</small></div>
        <p>{request.text}</p><div className="open-request-footer"><span>Posted by <strong>{request.studentName}</strong></span><button type="button" className="text-link" onClick={() => navigate(request.studentId ? `/student/${request.studentId}` : '/auth?mode=signin')}>Offer a swap ↗</button></div>
      </article>)}</div>
    </section>
  </section>
}
