import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ApiError } from '../../services/api.js'
import { getRecommendations, searchProfiles } from '../../services/discoveryService.js'
import { useProfile } from '../../profile/useProfile.js'
import './discovery.css'

// These mirror backend/src/utils/profileRules.js and discoveryValidation.js
const LEVELS = ['Beginner', 'Intermediate', 'Advanced']
const AVAILABILITY = ['Weekday mornings', 'Weekday evenings', 'Weekends', 'Flexible']
const MAX_TERM = 50
const PAGE_SIZE = 8
const AVATARS = ['avatar-lilac', 'avatar-peach', 'avatar-green', 'avatar-purple']

const noFilters = { search: '', teaches: '', learns: '', level: '', availability: '' }

export const avatarFor = (publicId) => AVATARS[[...publicId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATARS.length]
export const collegeLine = (profile) => [profile.branch, profile.admissionYear].filter(Boolean).join(' · ')

function MatchCard({ profile, match, onView }) {
  const [teach, ...moreTeach] = profile.skillsToTeach
  const [learn, ...moreLearn] = profile.skillsToLearn
  return (
    <motion.article className="match-card" layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.24 }}>
      <div className="match-card-top"><span className={`avatar ${avatarFor(profile.publicId)}`}>{profile.name.charAt(0).toUpperCase()}</span><span className="match-distance">{collegeLine(profile)}</span></div>
      <div className="match-person"><h3>{profile.name}</h3><span>{profile.availability[0]}{profile.availability.length > 1 ? ` +${profile.availability.length - 1}` : ''}</span></div>
      <div className="match-skill"><span className="match-label">CAN TEACH</span><strong>{teach.skillName}{moreTeach.length > 0 && <span className="discovery-more"> +{moreTeach.length}</span>}</strong><span className="match-level">{teach.skillLevel}</span></div>
      <div className="match-skill wants"><span className="match-label">HOPES TO LEARN</span><strong>{learn.skillName}{moreLearn.length > 0 && <span className="discovery-more"> +{moreLearn.length}</span>}</strong></div>
      {match && <p className="discovery-reason">{match.mutual && <span className="match-category">Two-way match</span>} {match.explanation}</p>}
      <button className="match-card-action" type="button" onClick={() => onView(profile)}>View profile <span>↗</span></button>
    </motion.article>
  )
}

// "People to learn with" for signed-in members: personalised recommendations, or everyone
// on campus with direct search and filters. Everything shown comes from the backend.
export default function DiscoverySection({ onView, onFinishProfile }) {
  const { profile: me } = useProfile()
  const complete = Boolean(me?.profileCompleted)
  const [view, setView] = useState('everyone')
  const [filters, setFilters] = useState(noFilters)
  const [applied, setApplied] = useState(noFilters)
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ status: 'loading', items: [], pagination: null, error: '' })

  const recommended = view === 'recommended' && complete

  useEffect(() => {
    if (complete) setView('recommended')
  }, [complete])

  // Typing waits a moment before searching, so each keystroke is not a request
  useEffect(() => {
    const timer = setTimeout(() => setApplied(filters), 350)
    return () => clearTimeout(timer)
  }, [filters])

  useEffect(() => {
    const controller = new AbortController()
    setState((current) => ({ ...current, status: 'loading', error: '' }))
    const request = recommended
      ? getRecommendations({ page, limit: PAGE_SIZE }, { signal: controller.signal })
      : searchProfiles({ ...applied, page, limit: PAGE_SIZE }, { signal: controller.signal })
    request.then(
      (data) => setState({
        status: 'ready',
        items: data.results.map((entry) => (recommended ? { profile: entry.profile, match: entry } : { profile: entry, match: null })),
        pagination: data.pagination,
        error: '',
      }),
      (failure) => {
        if (failure?.name === 'AbortError') return
        const message = failure instanceof ApiError ? failure.message : 'Could not load people right now.'
        setState({ status: 'error', items: [], pagination: null, error: message })
      },
    )
    // Answers that arrive after a newer search are dropped
    return () => controller.abort()
  }, [recommended, applied, page, attempt])

  const changeView = (next) => { setView(next); setPage(1) }
  const setFilter = (field, value) => { setFilters((current) => ({ ...current, [field]: value })); setPage(1) }
  const filtering = Object.values(applied).some(Boolean)
  const pagination = state.pagination

  return (
    <>
      <div className="section-heading matches-heading">
        <div><span className="section-kicker">START WITH A SHARED INTEREST</span><h2>People to learn with</h2><p className="matches-subtitle">{recommended ? 'Picked for you from what you teach and want to learn' : 'Students on campus who have shared their skills'}</p></div>
        {!recommended && <label className="skill-search"><span aria-hidden="true">⌕</span><input value={filters.search} maxLength={MAX_TERM} onChange={(event) => setFilter('search', event.target.value)} placeholder="Search skills or people" aria-label="Search people and skills" /></label>}
      </div>

      <div className="filter-row" aria-label="Choose what to show">
        <button className={`filter-chip ${recommended ? 'active' : ''}`} type="button" aria-pressed={recommended} onClick={() => (complete ? changeView('recommended') : onFinishProfile())}>Recommended for you</button>
        <button className={`filter-chip ${!recommended ? 'active' : ''}`} type="button" aria-pressed={!recommended} onClick={() => changeView('everyone')}>Everyone</button>
      </div>

      {!complete && view === 'recommended' && <p className="discovery-note">Finish your skill profile to get recommendations. <button className="text-link" type="button" onClick={onFinishProfile}>Complete profile ↗</button></p>}

      {!recommended && (
        <div className="discovery-filters">
          <label className="discovery-field">They can teach<input type="text" maxLength={MAX_TERM} placeholder="e.g. Guitar" value={filters.teaches} onChange={(event) => setFilter('teaches', event.target.value)} /></label>
          <label className="discovery-field">They want to learn<input type="text" maxLength={MAX_TERM} placeholder="e.g. Python" value={filters.learns} onChange={(event) => setFilter('learns', event.target.value)} /></label>
          <div className="discovery-chips" role="group" aria-label="Skill level">
            <button className={`filter-chip ${!filters.level ? 'active' : ''}`} type="button" aria-pressed={!filters.level} onClick={() => setFilter('level', '')}>Any level</button>
            {LEVELS.map((level) => <button className={`filter-chip ${filters.level === level ? 'active' : ''}`} type="button" key={level} aria-pressed={filters.level === level} onClick={() => setFilter('level', filters.level === level ? '' : level)}>{level}</button>)}
          </div>
          <div className="discovery-chips" role="group" aria-label="Availability">
            <button className={`filter-chip ${!filters.availability ? 'active' : ''}`} type="button" aria-pressed={!filters.availability} onClick={() => setFilter('availability', '')}>Any time</button>
            {AVAILABILITY.map((slot) => <button className={`filter-chip ${filters.availability === slot ? 'active' : ''}`} type="button" key={slot} aria-pressed={filters.availability === slot} onClick={() => setFilter('availability', filters.availability === slot ? '' : slot)}>{slot}</button>)}
          </div>
          {Object.values(filters).some(Boolean) && <button className="text-link discovery-clear" type="button" onClick={() => { setFilters(noFilters); setApplied(noFilters); setPage(1) }}>Clear filters ↗</button>}
        </div>
      )}

      <div aria-live="polite" aria-busy={state.status === 'loading'}>
        {state.status === 'error' && (
          <div className="empty-matches"><span>!</span><h3>Could not load people</h3><p>{state.error}</p><button type="button" className="text-link" onClick={() => setAttempt((count) => count + 1)}>Try again ↗</button></div>
        )}
        {state.status === 'loading' && state.items.length === 0 && <p className="discovery-note" role="status">Finding people…</p>}
        {state.status !== 'error' && (
          <motion.div className={`match-grid ${state.status === 'loading' ? 'is-loading' : ''}`} layout>
            <AnimatePresence mode="popLayout">
              {state.items.map(({ profile, match }) => <MatchCard key={profile.publicId} profile={profile} match={match} onView={onView} />)}
            </AnimatePresence>
            {state.status === 'ready' && state.items.length === 0 && (
              <div className="empty-matches"><span>✳</span>
                <h3>{recommended ? 'No recommendations yet' : filtering ? 'No one matches those filters' : 'No one has shared a profile yet'}</h3>
                <p>{recommended ? 'Recommendations appear when someone teaches what you want to learn, or wants what you teach. Try Everyone for now.' : filtering ? 'Try different words or clear a filter.' : 'Check back soon as more students join.'}</p>
                {recommended && <button type="button" className="text-link" onClick={() => changeView('everyone')}>Browse everyone ↗</button>}
              </div>
            )}
          </motion.div>
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <nav className="discovery-pager" aria-label="More people">
          <button className="filter-chip" type="button" disabled={page <= 1 || state.status === 'loading'} onClick={() => setPage((current) => current - 1)}>← Previous</button>
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <button className="filter-chip" type="button" disabled={page >= pagination.totalPages || state.status === 'loading'} onClick={() => setPage((current) => current + 1)}>Next →</button>
        </nav>
      )}
    </>
  )
}
