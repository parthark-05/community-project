import './App.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import FluidCursor from './components/FluidCursor.jsx'

const CampusExchangeMap = lazy(() => import('./components/CampusExchangeMap.jsx'))

const categories = [
  { icon: '♫', name: 'Music', detail: 'Guitar, vocals, piano' },
  { icon: '✦', name: 'Art & craft', detail: 'Sketching, pottery, design' },
  { icon: '⌘', name: 'Technology', detail: 'Coding, editing, tools' },
  { icon: '↗', name: 'Wellness', detail: 'Dance, fitness, yoga' },
]

const exampleMatches = [
  { name: 'Mira', initial: 'M', teaches: 'Watercolour painting', wants: 'Guitar basics', category: 'Art & craft', level: 'Intermediate', distance: '1.2 km', availability: 'Weekends', avatar: 'avatar-lilac' },
  { name: 'Aarav', initial: 'A', teaches: 'Acoustic guitar', wants: 'Digital illustration', category: 'Music', level: 'Advanced', distance: '0.8 km', availability: 'Evenings', avatar: 'avatar-peach' },
  { name: 'Ishita', initial: 'I', teaches: 'Contemporary dance', wants: 'Portrait sketching', category: 'Wellness', level: 'Intermediate', distance: '2.4 km', availability: 'After class', avatar: 'avatar-green' },
  { name: 'Kabir', initial: 'K', teaches: 'Python basics', wants: 'Vocal practice', category: 'Technology', level: 'Beginner', distance: '3.1 km', availability: 'Flexible', avatar: 'avatar-purple' },
]

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none">
        <path d="M8 14.5h10.5a6.5 6.5 0 0 1 0 13H14a6 6 0 0 1 0-12h2" />
        <path d="M32 25.5H21.5a6.5 6.5 0 0 1 0-13H26a6 6 0 0 1 0 12h-2" />
      </svg>
    </span>
  )
}

function GlassSelect({ fieldId, label, value, placeholder, options, onChange, error }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div className="profile-field glass-select-field" ref={rootRef}>
      <span id={`${fieldId}-label`}>{label}</span>
      <button className="glass-select-trigger" type="button" aria-labelledby={`${fieldId}-label`} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${fieldId}-options`} aria-invalid={Boolean(error)} onClick={() => setOpen((current) => !current)}>
        <span>{value || placeholder}</span><span className={`glass-select-chevron ${open ? 'is-open' : ''}`} aria-hidden="true">⌄</span>
      </button>
      {open && <div className="glass-select-menu" id={`${fieldId}-options`} role="listbox" aria-labelledby={`${fieldId}-label`}>
        {options.map((option) => <button className={`glass-select-option ${value === option.label ? 'is-selected' : ''}`} type="button" role="option" aria-selected={value === option.label} key={option.label} onClick={() => { onChange(option.label); setOpen(false) }}>
          <span className="glass-select-option-icon">{option.icon}</span><span>{option.label}</span>{value === option.label && <span className="glass-select-option-check">✓</span>}
        </button>)}
      </div>}
      {error && <span className="profile-field-error" role="alert">{error}</span>}
    </div>
  )
}

const levelOptions = [
  { label: 'Beginner', icon: '◌' },
  { label: 'Intermediate', icon: '◉' },
  { label: 'Advanced', icon: '✦' },
]
const availabilityOptions = [
  { label: 'Weekday mornings', icon: '☼' },
  { label: 'Weekday evenings', icon: '☾' },
  { label: 'Weekends', icon: '✳' },
  { label: 'Flexible', icon: '↔' },
]

function getPasswordStrength(password) {
  if (!password) return null
  const checks = [
    password.length >= 8,
    password.length >= 12,
    password.length >= 16,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ]
  const score = checks.filter(Boolean).length
  if (password.length < 12 || score <= 2) return { label: 'Weak', level: 'weak', score: 1 }
  if (password.length >= 16 && score >= 5) return { label: 'Strong', level: 'strong', score: 3 }
  return { label: 'Medium', level: 'medium', score: 2 }
}

function App() {
  const [activeCategory, setActiveCategory] = useState('All skills')
  const [skillSearch, setSkillSearch] = useState('')
  const [activeModal, setActiveModal] = useState(null)
  const [profileDraft, setProfileDraft] = useState({ collegeEmail: '', teaches: '', teachLevel: 'Beginner', wantsToLearn: '', learnLevel: 'Beginner', availability: '' })
  const [profilePassword, setProfilePassword] = useState('')
  const [profilePasswordError, setProfilePasswordError] = useState('')
  const [showProfilePassword, setShowProfilePassword] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [availabilityError, setAvailabilityError] = useState('')
  const [signInDraft, setSignInDraft] = useState({ email: '', password: '' })
  const [signInMessage, setSignInMessage] = useState('')
  const [savedProfile, setSavedProfile] = useState(null)
  const [selectedMatch, setSelectedMatch] = useState(null)
  const [requestPrepared, setRequestPrepared] = useState(false)
  const [showProposalForm, setShowProposalForm] = useState(false)
  const [requestDraft, setRequestDraft] = useState({ date: '', time: '', place: '' })
  const [scrollProgress, setScrollProgress] = useState(0)
  const scrollDragRef = useRef(false)
  const passwordStrength = getPasswordStrength(profilePassword)

  useEffect(() => {
    let frame = 0
    let smoothFrame = 0
    let targetScrollY = window.scrollY
    const updateParallax = () => {
      frame = 0
      document.documentElement.style.setProperty('--page-scroll', `${window.scrollY}px`)
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
      const nextProgress = max ? Math.round((window.scrollY / max) * 100) : 0
      setScrollProgress((current) => current === nextProgress ? current : nextProgress)
    }
    const scheduleParallax = () => {
      if (!frame) frame = requestAnimationFrame(updateParallax)
    }
    const maxScrollY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const animateScroll = () => {
      const current = window.scrollY
      const difference = targetScrollY - current
      if (Math.abs(difference) < 0.7) {
        window.scrollTo(0, targetScrollY)
        smoothFrame = 0
        return
      }
      window.scrollTo(0, current + difference * 0.09)
      smoothFrame = requestAnimationFrame(animateScroll)
    }
    const startSmoothScroll = (destination) => {
      targetScrollY = Math.max(0, Math.min(destination, maxScrollY()))
      if (!smoothFrame) smoothFrame = requestAnimationFrame(animateScroll)
    }
    const handleWheel = (event) => {
      if (event.ctrlKey || window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.style.overflow === 'hidden') return
      const eventElement = event.target instanceof Element ? event.target : null
      if (eventElement?.closest('.profile-dialog') || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
      const delta = event.deltaY * multiplier * 0.82
      const base = smoothFrame ? targetScrollY : window.scrollY
      const nextTarget = Math.max(0, Math.min(base + delta, maxScrollY()))
      if (nextTarget === window.scrollY && !smoothFrame) return
      event.preventDefault()
      startSmoothScroll(nextTarget)
    }
    const handleAnchorClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const eventElement = event.target instanceof Element ? event.target : null
      const anchor = eventElement?.closest('a[href^="#"]')
      if (!anchor || anchor.target === '_blank') return
      const hash = anchor.getAttribute('href')
      const target = hash && document.getElementById(decodeURIComponent(hash.slice(1)))
      if (!target) return
      event.preventDefault()
      if (window.location.hash !== hash) window.history.pushState(null, '', hash)
      startSmoothScroll(target.getBoundingClientRect().top + window.scrollY)
    }

    updateParallax()
    window.addEventListener('scroll', scheduleParallax, { passive: true })
    window.addEventListener('wheel', handleWheel, { passive: false })
    document.addEventListener('click', handleAnchorClick)
    return () => {
      window.removeEventListener('scroll', scheduleParallax)
      window.removeEventListener('wheel', handleWheel)
      document.removeEventListener('click', handleAnchorClick)
      if (frame) cancelAnimationFrame(frame)
      if (smoothFrame) cancelAnimationFrame(smoothFrame)
      document.documentElement.style.removeProperty('--page-scroll')
    }
  }, [])

  useEffect(() => {
    if (!activeModal) return undefined
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setActiveModal(null)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [activeModal])

  useEffect(() => {
    if (activeModal !== 'signin') return undefined
    return () => setSignInDraft((current) => current.password ? { ...current, password: '' } : current)
  }, [activeModal])

  useEffect(() => {
    if (activeModal !== 'profile') return undefined
    return () => {
      setProfilePassword('')
      setProfilePasswordError('')
      setShowProfilePassword(false)
    }
  }, [activeModal])

  useEffect(() => {
    const root = document.documentElement
    if (activeModal === 'profile' && passwordStrength) {
      root.dataset.passwordStrength = passwordStrength.level
    } else {
      delete root.dataset.passwordStrength
    }
    return () => delete root.dataset.passwordStrength
  }, [activeModal, passwordStrength?.level])

  const updateProfile = (field) => (event) => {
    setProfileDraft((current) => ({ ...current, [field]: event.target.value }))
  }

  const saveProfilePreview = (event) => {
    event.preventDefault()
    if (!/^[^\s@]+@rnsit\.ac\.in$/i.test(profileDraft.collegeEmail.trim())) {
      setEmailError('Please use your official RNSIT email ending in @rnsit.ac.in.')
      return
    }
    if (!profileDraft.availability) {
      setAvailabilityError('Choose when you are usually free.')
      return
    }
    if (profilePassword.length < 12) {
      setProfilePasswordError('Use at least 12 characters for your password.')
      return
    }
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget.reportValidity()
      return
    }
    setEmailError('')
    setProfilePasswordError('')
    setSavedProfile(profileDraft)
    setProfilePassword('')
    setActiveModal(null)
  }

  const submitSignIn = (event) => {
    event.preventDefault()
    if (!/^[^\s@]+@rnsit\.ac\.in$/i.test(signInDraft.email.trim())) {
      setSignInMessage('Use your official RNSIT email ending in @rnsit.ac.in.')
      setSignInDraft((current) => ({ ...current, password: '' }))
      return
    }
    if (!signInDraft.password) {
      setSignInMessage('Enter your password to continue.')
      return
    }
    setSignInMessage('Sign-in will be available once account authentication is connected.')
    setSignInDraft((current) => ({ ...current, password: '' }))
  }

  const visibleMatches = exampleMatches.filter((match) => {
    const matchesCategory = activeCategory === 'All skills' || match.category === activeCategory
    const searchText = `${match.name} ${match.teaches} ${match.wants} ${match.category}`.toLowerCase()
    return matchesCategory && searchText.includes(skillSearch.trim().toLowerCase())
  })

  const scrollToRatio = (ratio) => {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    window.scrollTo(0, max * Math.max(0, Math.min(1, ratio)))
  }
  const scrollTrackRatio = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    scrollToRatio((event.clientY - bounds.top) / bounds.height)
  }
  const handleScrollTrackKeyDown = (event) => {
    const increments = { ArrowUp: -4, ArrowDown: 4, PageUp: -15, PageDown: 15 }
    if (event.key === 'Home') { event.preventDefault(); scrollToRatio(0) }
    else if (event.key === 'End') { event.preventDefault(); scrollToRatio(1) }
    else if (increments[event.key]) { event.preventDefault(); scrollToRatio((scrollProgress + increments[event.key]) / 100) }
  }

  return (
    <main id="page-content">
      {!activeModal && <FluidCursor />}
      {!activeModal && <div className="scroll-guide" aria-label="Page scroll position">
        <output className="scroll-guide-percent" aria-live="off">{String(scrollProgress).padStart(2, '0')}<span>%</span></output>
        <div
          className="scroll-guide-track"
          role="scrollbar"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={scrollProgress}
          aria-controls="page-content"
          aria-label="Page scroll position"
          tabIndex={0}
          onPointerDown={(event) => { scrollDragRef.current = true; event.currentTarget.setPointerCapture(event.pointerId); scrollTrackRatio(event) }}
          onPointerMove={(event) => { if (scrollDragRef.current) scrollTrackRatio(event) }}
          onPointerUp={() => { scrollDragRef.current = false }}
          onPointerCancel={() => { scrollDragRef.current = false }}
          onKeyDown={handleScrollTrackKeyDown}
        >
          <span className="scroll-guide-thumb" style={{ top: `calc(${scrollProgress}% - ${scrollProgress * 0.18}px)` }} />
        </div>
      </div>}
      <header className="topbar page-width">
          <a className="brand" href="#home" aria-label="KalaSetu home">
          <BrandMark />
          <span>KalaSetu</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <motion.a href="#discover" whileTap={{ scale: 0.94, rotateX: 9, rotateY: -4 }} style={{ transformPerspective: 650 }}>Explore skills</motion.a>
          <motion.a href="#how-it-works" whileTap={{ scale: 0.94, rotateX: 9, rotateY: 4 }} style={{ transformPerspective: 650 }}>How it works</motion.a>
        </nav>
        <div className="nav-actions">
          <button className="sign-in" type="button" onClick={() => { setSignInMessage(''); setActiveModal('signin') }}>Sign in</button>
          <button className="button button-small" type="button" onClick={() => setActiveModal('profile')}>Join the community <span>↗</span></button>
        </div>
      </header>

      {savedProfile && (
        <motion.div className="profile-save-notice page-width" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <span className="profile-save-check">✓</span>
          <span><strong>Skill profile preview saved</strong><small>{savedProfile.teaches} · {savedProfile.teachLevel} <span aria-hidden="true">↔</span> {savedProfile.wantsToLearn} · {savedProfile.learnLevel}</small></span>
          <button type="button" onClick={() => setActiveModal('profile')}>Edit profile</button>
        </motion.div>
      )}

      <section className="hero page-width" id="home">
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }}>
          <div className="eyebrow"><span className="eyebrow-dot" /> A little closer to what you love</div>
          <h1>Learn something new.<br /><em>Teach something you love.</em></h1>
          <p className="hero-description">Find your people, exchange skills, and grow together — right here in your campus community.</p>
          <div className="hero-actions">
            <a className="button" href="#matches">Find your next skill <span>↗</span></a>
            <a className="text-link" href="#how-it-works">How KalaSetu works <span>↓</span></a>
          </div>
          <div className="local-note"><span className="pin">⌖</span><span><strong>Close to campus, made for community</strong><small>Skill sessions are checked in within a 5 km campus zone</small></span></div>
        </motion.div>

        <div className="showcase-row" aria-label="Example of a campus skill exchange">
          <motion.article className="showcase-card showcase-left" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.65 }} whileHover={{ y: -7 }}>
            <div className="showcase-card-head"><span className="showcase-icon">♫</span><span className="showcase-tag">CAN TEACH</span></div>
            <span className="card-kicker">A SKILL TO SHARE</span>
            <h3>Acoustic guitar</h3>
            <div className="skill-meter"><span style={{ width: '72%' }} /></div>
            <div className="showcase-foot"><span className="avatar avatar-peach">A</span><span><strong>Aarav</strong><small>Intermediate · evenings</small></span><span className="foot-arrow">↗</span></div>
          </motion.article>

          <motion.article className="showcase-card showcase-center" initial={{ opacity: 0, y: 34, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.34, duration: 0.7, ease: 'easeOut' }}>
            <span className="center-tag">YOUR NEXT SKILL EXCHANGE</span>
            <div className="exchange-orb"><span className="orb-ring ring-one" /><span className="orb-ring ring-two" /><span className="orb-core">↗</span><i className="orb-dot dot-one" /><i className="orb-dot dot-two" /></div>
            <h3>Give a little.<br />Learn a lot.</h3>
            <span className="center-zone"><span /> WITHIN 5 KM OF CAMPUS</span>
          </motion.article>

          <motion.article className="showcase-card showcase-right" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.48, duration: 0.65 }} whileHover={{ y: -7 }}>
            <div className="showcase-card-head"><span className="showcase-icon learn-icon">✿</span><span className="showcase-tag purple-tag">WANTS TO LEARN</span></div>
            <span className="card-kicker">A NEW THING TO TRY</span>
            <h3>Watercolour art</h3>
            <div className="skill-meter purple-meter"><span style={{ width: '48%' }} /></div>
            <div className="showcase-foot"><span className="avatar avatar-lilac">M</span><span><strong>Mira</strong><small>Beginner · weekends</small></span><span className="foot-arrow">↗</span></div>
          </motion.article>
        </div>
      </section>

      <section className="community-strip page-width" aria-label="Community highlights">
        <div className="strip-intro"><span className="strip-mark">✳</span><span>One campus.<br /><strong>Countless things to learn.</strong></span></div>
        <div className="strip-stat"><strong>01</strong><span>Share what<br />you know</span></div>
        <div className="strip-stat"><strong>02</strong><span>Find your<br />skill match</span></div>
        <div className="strip-stat"><strong>03</strong><span>Learn from<br />each other</span></div>
        <div className="strip-end">A little knowledge<br /><em>goes a long way.</em></div>
      </section>

      <section className="discover page-width" id="discover">
        <div className="section-heading">
          <div><span className="section-kicker">A WORLD OF SKILLS, RIGHT HERE</span><h2>What are you curious about?</h2></div>
          <a className="text-link" href="#matches">See example matches <span>↗</span></a>
        </div>
        <div className="category-grid">
          {categories.map((category, index) => (
            <motion.button className={`category-card category-${index + 1} ${activeCategory === category.name ? 'is-selected' : ''}`} type="button" onClick={() => { setActiveCategory(category.name); document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth' }) }} key={category.name} initial={{ opacity: 0, y: 15 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.4, delay: index * 0.07 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97, rotateX: 5, rotateY: -2 }} style={{ transformPerspective: 700 }}>
              <span className="category-icon">{category.icon}</span><span className="category-arrow">↗</span>
              <h3>{category.name}</h3><p>{category.detail}</p>
            </motion.button>
          ))}
        </div>
      </section>

      <section className="matches page-width" id="matches">
        <div className="section-heading matches-heading">
          <div><span className="section-kicker">START WITH A SHARED INTEREST</span><h2>People to learn with</h2><p className="matches-subtitle">Example campus profiles · shown for the design preview</p></div>
          <label className="skill-search"><span aria-hidden="true">⌕</span><input value={skillSearch} onChange={(event) => setSkillSearch(event.target.value)} placeholder="Search skills or people" aria-label="Search example skill matches" /><kbd>/</kbd></label>
        </div>
        <div className="filter-row" aria-label="Filter by skill category">
          {['All skills', ...categories.map((category) => category.name)].map((category) => (
            <motion.button className={`filter-chip ${activeCategory === category ? 'active' : ''}`} type="button" key={category} onClick={() => setActiveCategory(category)} aria-pressed={activeCategory === category} whileTap={{ scale: 0.94, rotateX: 9, y: 1 }} style={{ transformPerspective: 650 }}>{category}</motion.button>
          ))}
          <span className="zone-chip"><span /> Within 5 km of campus</span>
        </div>
        <motion.div className="match-grid" layout>
          <AnimatePresence mode="popLayout">
            {visibleMatches.map((match) => (
              <motion.article className="match-card" key={match.name} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.24 }}>
                <div className="match-card-top"><span className={`avatar ${match.avatar}`}>{match.initial}</span><span className="match-distance">⌖ {match.distance}</span></div>
                <div className="match-person"><h3>{match.name}</h3><span>{match.availability}</span></div>
                <div className="match-skill"><span className="match-label">CAN TEACH</span><strong>{match.teaches}</strong><span className="match-level">{match.level}</span></div>
                <div className="match-skill wants"><span className="match-label">HOPES TO LEARN</span><strong>{match.wants}</strong></div>
                <span className="match-category">{match.category}</span>
                <button className="match-card-action" type="button" onClick={() => { setSelectedMatch(match); setRequestPrepared(false); setShowProposalForm(false); setRequestDraft({ date: '', time: '', place: '' }); setActiveModal('exchange') }}>View exchange <span>↗</span></button>
              </motion.article>
            ))}
          </AnimatePresence>
          {visibleMatches.length === 0 && <div className="empty-matches"><span>✳</span><h3>No example matches yet</h3><p>Try another skill or category.</p><button type="button" className="text-link" onClick={() => { setActiveCategory('All skills'); setSkillSearch('') }}>Clear filters ↗</button></div>}
        </motion.div>
      </section>

      <section className="how page-width" id="how-it-works">
        <div className="how-heading"><span className="section-kicker">SIMPLE, HUMAN, LOCAL</span><h2>Learning is better<br />when it goes both ways.</h2><p>No fees to book. Just people sharing what they love, building skills and community along the way.</p><button className="button button-light" type="button" onClick={() => setActiveModal('profile')}>Get started <span>↗</span></button></div>
        <div className="steps">
          <article className="step"><span className="step-number">01</span><div><h3>Put your skills out there</h3><p>Tell the community what you can teach and what you’re excited to learn.</p></div><span className="step-symbol">✳</span></article>
          <article className="step"><span className="step-number">02</span><div><h3>Find your kind of match</h3><p>Browse people, skill levels and availability across your campus community.</p></div><span className="step-symbol">⌕</span></article>
          <article className="step"><span className="step-number">03</span><div><h3>Meet, learn, share feedback</h3><p>Arrange a session together and celebrate what you learned from each other.</p></div><span className="step-symbol">↗</span></article>
        </div>
      </section>

      <footer className="footer page-width" id="join">
        <a className="brand" href="#home"><BrandMark /><span>KalaSetu</span></a>
        <span>A little skill from you. A new world for someone else.</span>
        <a className="footer-link" id="sign-in" href="#home">Your campus, your community <span>✳</span></a>
      </footer>

      {createPortal(
        <AnimatePresence>
          {activeModal && (
          <motion.div className="profile-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveModal(null) }}>
            <FluidCursor insideModal />
            <motion.section className={`profile-dialog ${activeModal === 'signin' ? 'signin-dialog' : ''} ${activeModal === 'profile' && passwordStrength ? `password-shake-${passwordStrength.level}` : ''}`} role="dialog" aria-modal="true" aria-labelledby="profile-dialog-title" initial={{ opacity: 0, y: 22, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
              <div className="profile-dialog-topline"><span className="profile-dialog-mark">✳</span><button className="profile-close" type="button" aria-label="Close dialog" onClick={() => setActiveModal(null)}>×</button></div>
              {activeModal === 'exchange' && selectedMatch ? <>
                <span className="section-kicker">SKILL EXCHANGE PROFILE</span>
                <h2 id="profile-dialog-title">Meet {selectedMatch.name}</h2>
                <p className="profile-dialog-copy">See what you could teach each other and decide whether to start a conversation.</p>
                <div className="exchange-detail-top"><span className={`avatar ${selectedMatch.avatar}`}>{selectedMatch.initial}</span><span><strong>{selectedMatch.distance} from campus</strong><small>Usually free: {selectedMatch.availability}</small></span><span className="match-category">{selectedMatch.category}</span></div>
                <div className="exchange-detail-grid">
                  <div><span className="match-label">THEY CAN TEACH</span><strong>{selectedMatch.teaches}</strong><small>{selectedMatch.level} level</small></div>
                  <span className="exchange-detail-arrow" aria-hidden="true">↔</span>
                  <div><span className="match-label">THEY WANT TO LEARN</span><strong>{selectedMatch.wants}</strong><small>Share your level in your profile</small></div>
                </div>
                <div className="exchange-local-note"><span>⌖</span><span><strong>Within the campus community</strong><small>Session check-in is available within 5 km of RNSIT.</small></span></div>
                <Suspense fallback={<div className="campus-map-loading">Preparing the campus map…</div>}><CampusExchangeMap match={selectedMatch} /></Suspense>
                {!requestPrepared && !showProposalForm && <button className="button profile-submit" type="button" onClick={() => setShowProposalForm(true)}>Propose a session <span>↗</span></button>}
                {showProposalForm && <form className="session-proposal-form" onSubmit={(event) => { event.preventDefault(); setRequestPrepared(true); setShowProposalForm(false) }}>
                  <div><strong>Suggest a time to learn together</strong><small>Choose a time and a place you both agree on.</small></div>
                  <div className="session-proposal-fields">
                    <label className="profile-field">Date<input type="date" min={new Date().toISOString().slice(0, 10)} value={requestDraft.date} onChange={(event) => setRequestDraft((current) => ({ ...current, date: event.target.value }))} required /></label>
                    <label className="profile-field">Time<input type="time" value={requestDraft.time} onChange={(event) => setRequestDraft((current) => ({ ...current, time: event.target.value }))} required /></label>
                    <label className="profile-field profile-field-wide">Meeting place<input type="text" placeholder="e.g., RNSIT library or a nearby park" value={requestDraft.place} onChange={(event) => setRequestDraft((current) => ({ ...current, place: event.target.value }))} maxLength={80} required /></label>
                  </div>
                  <small className="session-zone-hint">Session location is agreed between you. Check-in and checkout must happen within 5 km of RNSIT.</small>
                  <div className="session-proposal-actions"><button className="button profile-submit" type="submit">Preview request <span>↗</span></button><button className="session-cancel" type="button" onClick={() => setShowProposalForm(false)}>Cancel</button></div>
                </form>}
                {requestPrepared && <div className="request-tracker" role="status">
                  <div className="request-tracker-heading"><span className="section-kicker">SESSION REQUEST · LOCAL PREVIEW</span><span className="request-status-pill">Awaiting response</span></div>
                  <strong className="request-tracker-title">Proposed session with {selectedMatch.name}</strong>
                  <div className="request-session-summary"><span>◷ {new Date(`${requestDraft.date}T${requestDraft.time}`).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span><span>⌖ {requestDraft.place}</span></div>
                  <div className="request-tracker-steps"><span className="is-complete"><i>✓</i> Request prepared</span><span className="is-current"><i>02</i> Waiting for their response</span><span><i>03</i> Agree and confirm</span><span><i>04</i> Shared check-in code after acceptance</span></div>
                  <button className="request-edit-button" type="button" onClick={() => { setRequestPrepared(false); setShowProposalForm(true) }}>Edit proposal</button>
                </div>}
                <p className="profile-demo-note">Preview only: requests, responses, and check-in codes are not connected to a service yet.</p>
              </> : activeModal === 'signin' ? <>
                <span className="section-kicker">REGISTERED MEMBERS</span>
                <h2 id="profile-dialog-title">Sign in</h2>
                <p className="profile-dialog-copy">Already have a KalaSetu account? Sign in with your registered RNSIT college email and password.</p>
                <form className="profile-form signin-form" onSubmit={submitSignIn} noValidate>
                  <label className="profile-field profile-field-wide">RNSIT college email
                    <input type="email" autoComplete="email" placeholder="you@rnsit.ac.in" value={signInDraft.email} onChange={(event) => { setSignInDraft((current) => ({ ...current, email: event.target.value })); setSignInMessage('') }} required />
                  </label>
                  <label className="profile-field profile-field-wide">Password
                    <input type="password" autoComplete="current-password" placeholder="Enter your password" value={signInDraft.password} onChange={(event) => { setSignInDraft((current) => ({ ...current, password: event.target.value })); setSignInMessage('') }} required />
                  </label>
                  {signInMessage && <p className="profile-form-message" role="status">{signInMessage}</p>}
                  <button className="button profile-submit profile-field-wide" type="submit">Sign in <span>↗</span></button>
                </form>
                <div className="signin-signup-prompt"><span>New to KalaSetu?</span><button className="signin-signup-link" type="button" onClick={() => { setEmailError(''); setActiveModal('profile') }}>Sign up</button></div>
                <p className="profile-demo-note signin-note">Preview only: this does not authenticate you. Do not enter a real password.</p>
              </> : <>
              <span className="section-kicker">START WITH WHAT YOU LOVE</span>
              <h2 id="profile-dialog-title">Create your skill profile</h2>
              <p className="profile-dialog-copy">Share what you can teach and what you’re excited to learn. You can update this later.</p>

              <form className="profile-form" onSubmit={saveProfilePreview} noValidate>
                <label className="profile-field profile-field-wide">RNSIT college email
                  <input type="email" autoComplete="email" aria-describedby="profile-email-hint" aria-invalid={Boolean(emailError)} placeholder="you@rnsit.ac.in" value={profileDraft.collegeEmail} onChange={(event) => { updateProfile('collegeEmail')(event); if (emailError) setEmailError('') }} required />
                  {emailError && <span className="profile-field-error" role="alert">{emailError}</span>}
                  <small id="profile-email-hint">Use your official @rnsit.ac.in address. Email verification will connect when the backend is ready.</small>
                </label>
                <div className="profile-field profile-field-wide">
                  <label htmlFor="create-profile-password">Create password</label>
                  <div className="password-input-wrap">
                    <input id="create-profile-password" type={showProfilePassword ? 'text' : 'password'} autoComplete="new-password" aria-describedby="profile-password-hint" aria-invalid={Boolean(profilePasswordError)} placeholder="At least 12 characters" minLength={12} value={profilePassword} onChange={(event) => { setProfilePassword(event.target.value); if (profilePasswordError) setProfilePasswordError('') }} required />
                    <button className="password-visibility-toggle" type="button" aria-label={showProfilePassword ? 'Hide password' : 'Show password'} aria-pressed={showProfilePassword} onClick={() => setShowProfilePassword((visible) => !visible)}>{showProfilePassword ? 'Hide' : 'Show'}</button>
                  </div>
                  {profilePasswordError ? <span className="profile-field-error" role="alert">{profilePasswordError}</span> : <small id="profile-password-hint">Use a unique password with at least 12 characters.</small>}
                  {passwordStrength && <div className={`password-strength-meter is-${passwordStrength.level}`} role="meter" aria-label={`Password strength: ${passwordStrength.label}`} aria-valuemin="1" aria-valuemax="3" aria-valuenow={passwordStrength.score} aria-valuetext={passwordStrength.label}>
                    <span className="password-strength-track" aria-hidden="true">{[1, 2, 3].map((step) => <i className={step <= passwordStrength.score ? 'is-active' : ''} key={step} />)}</span>
                    <strong>{passwordStrength.level === 'weak' ? '⚠ ' : passwordStrength.level === 'strong' ? '✓ ' : ''}{passwordStrength.label}</strong>
                  </div>}
                </div>
                <label className="profile-field">I can teach
                  <input type="text" placeholder="e.g. Guitar" value={profileDraft.teaches} onChange={updateProfile('teaches')} required />
                </label>
                <GlassSelect fieldId="teach-level" label="My level" value={profileDraft.teachLevel} options={levelOptions} onChange={(teachLevel) => setProfileDraft((current) => ({ ...current, teachLevel }))} />
                <label className="profile-field">I want to learn
                  <input type="text" placeholder="e.g. Dancing" value={profileDraft.wantsToLearn} onChange={updateProfile('wantsToLearn')} required />
                </label>
                <GlassSelect fieldId="learn-level" label="My level" value={profileDraft.learnLevel} options={levelOptions} onChange={(learnLevel) => setProfileDraft((current) => ({ ...current, learnLevel }))} />
                <GlassSelect fieldId="availability" label="When are you usually free?" value={profileDraft.availability} placeholder="Select your availability" options={availabilityOptions} error={availabilityError} onChange={(availability) => { setProfileDraft((current) => ({ ...current, availability })); setAvailabilityError('') }} />
                <p className="profile-demo-note">UI preview only: no account is created. The password is cleared and not sent or saved.</p>
                <button className="button profile-submit profile-field-wide" type="submit">Save my skill profile <span>↗</span></button>
              </form>
              </>}
            </motion.section>
          </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </main>
  )
}

export default App
