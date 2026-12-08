import './App.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import FluidCursor from './components/FluidCursor.jsx'
import AppNav from './components/AppNav.jsx'
import DemoAccountPicker from './components/DemoAccountPicker.jsx'
import DropdownSelect from './components/DropdownSelect.jsx'
import SkillLevel from './components/SkillLevel.jsx'
import BackendAuthPage from './pages/BackendAuthPage.jsx'
import ExplorePage from './pages/ExplorePage.jsx'
import BackendExplorePage from './pages/BackendExplorePage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import StudentProfilePage from './pages/StudentProfilePage.jsx'
import { demoAccounts, demoStudent, featuredMatches, initialOpenRequests, initialSwapRequests, skillCategories } from './data/mockCampusData.js'
import { useAuth } from './auth/useAuth.js'
import { useProfile } from './profile/useProfile.js'

const CampusExchangeMap = lazy(() => import('./components/CampusExchangeMap.jsx'))

const categories = skillCategories
const exampleMatches = featuredMatches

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

const seedDemoRequests = () => initialSwapRequests.map((request) => {
  const incoming = request.direction === 'incoming'
  return {
    ...request,
    requesterId: incoming ? request.studentId : demoStudent.id,
    recipientId: incoming ? demoStudent.id : request.studentId,
    requesterName: incoming ? request.studentName : demoStudent.name,
    recipientName: incoming ? demoStudent.name : request.studentName,
    isDemoNotification: false,
  }
})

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

function toLocalDateInput(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function SessionDatePicker({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => {
    const selected = value ? new Date(`${value}T12:00:00`) : new Date()
    return new Date(selected.getFullYear(), selected.getMonth(), 1)
  })
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const calendarDays = Array.from({ length: 42 }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - firstWeekday + 1))
  const selectedValue = value ? new Date(`${value}T12:00:00`) : null

  return (
    <div className="profile-field session-picker-field">
      <span id="session-date-label">Date</span>
      <button className="session-picker-trigger" type="button" aria-labelledby="session-date-label" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        <span>{selectedValue ? selectedValue.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a date'}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M7.5 3v4M16.5 3v4M4 9h16" /></svg>
      </button>
      {open && <div className="session-date-popover" role="dialog" aria-label="Choose session date">
        <div className="session-calendar-heading">
          <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <div><button type="button" aria-label="Previous month" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}>‹</button><button type="button" aria-label="Next month" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}>›</button></div>
        </div>
        <div className="session-calendar-grid session-calendar-weekdays" aria-hidden="true">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
        <div className="session-calendar-grid">
          {calendarDays.map((day, index) => {
            const dateValue = toLocalDateInput(day)
            const isCurrentMonth = day.getMonth() === month.getMonth()
            const isSelected = value === dateValue
            const isToday = toLocalDateInput(day) === toLocalDateInput(today)
            return <button key={`${dateValue}-${index}`} type="button" className={`${isCurrentMonth ? '' : 'is-outside'} ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`} disabled={day < today} aria-pressed={isSelected} onClick={() => { onChange(dateValue); setOpen(false) }}>{day.getDate()}</button>
          })}
        </div>
        <div className="session-calendar-footer"><button type="button" onClick={() => { onChange(''); setOpen(false) }}>Clear</button><button type="button" onClick={() => { onChange(toLocalDateInput(new Date())); setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setOpen(false) }}>Today</button></div>
      </div>}
    </div>
  )
}

function SessionTimePicker({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState('hour')
  const [hour, setHour] = useState(12)
  const [minute, setMinute] = useState(0)
  const [period, setPeriod] = useState('AM')
  const currentHour = value ? Number(value.split(':')[0]) : null
  const currentMinute = value ? Number(value.split(':')[1]) : null
  const displayHour = currentHour === null ? '' : String(currentHour % 12 || 12).padStart(2, '0')
  const displayMinute = currentMinute === null ? '' : String(currentMinute).padStart(2, '0')
  const dialValues = stage === 'hour' ? Array.from({ length: 12 }, (_, index) => index + 1) : Array.from({ length: 12 }, (_, index) => index * 5)
  const currentDialValue = stage === 'hour' ? hour : minute

  const openPicker = () => {
    const now = new Date()
    const initialHour = currentHour ?? now.getHours()
    setHour(initialHour % 12 || 12)
    setMinute(currentMinute ?? now.getMinutes())
    setPeriod(initialHour >= 12 ? 'PM' : 'AM')
    setStage('hour')
    setOpen((current) => !current)
  }

  const finish = () => {
    const hour24 = (hour % 12) + (period === 'PM' ? 12 : 0)
    onChange(`${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
    setOpen(false)
  }

  return (
    <div className="profile-field session-picker-field">
      <span id="session-time-label">Time</span>
      <button className="session-picker-trigger" type="button" aria-labelledby="session-time-label" aria-haspopup="dialog" aria-expanded={open} onClick={openPicker}>
        <span>{value ? new Date(`2000-01-01T${value}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'Choose a time'}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </button>
      {open && <div className="session-clock-popover" role="dialog" aria-label="Choose session time">
        <div className="session-clock-readout">
          <div><button type="button" className={stage === 'hour' ? 'is-active' : ''} onClick={() => setStage('hour')}>{String(hour).padStart(2, '0')}</button><span>:</span><button type="button" className={stage === 'minute' ? 'is-active' : ''} onClick={() => setStage('minute')}>{String(minute).padStart(2, '0')}</button></div>
          <div className="session-clock-period"><button type="button" className={period === 'AM' ? 'is-active' : ''} onClick={() => setPeriod('AM')}>AM</button><button type="button" className={period === 'PM' ? 'is-active' : ''} onClick={() => setPeriod('PM')}>PM</button></div>
        </div>
        <div className="session-clock-dial" aria-label={stage === 'hour' ? 'Select hour' : 'Select minute'} onClick={(event) => {
          if (stage !== 'minute') return
          const bounds = event.currentTarget.getBoundingClientRect()
          const angle = (Math.atan2(event.clientX - (bounds.left + bounds.width / 2), -(event.clientY - (bounds.top + bounds.height / 2))) * 180 / Math.PI + 360) % 360
          setMinute(Math.round(angle / 6) % 60)
        }}>
          <span className="session-clock-hand" style={{ transform: `rotate(${(currentDialValue % 12) * 30}deg)` }} />
          <span className="session-clock-center" />
          {dialValues.map((dialValue, index) => {
            const angle = index * 30 * Math.PI / 180
            const isSelected = stage === 'hour' ? dialValue === hour : dialValue === minute
            return <button key={dialValue} type="button" className={isSelected ? 'is-selected' : ''} style={{ left: `${50 + Math.sin(angle) * 38}%`, top: `${50 - Math.cos(angle) * 38}%` }} onClick={() => {
              if (stage === 'hour') { setHour(dialValue); setStage('minute') }
              else setMinute(dialValue)
            }}>{stage === 'minute' ? String(dialValue).padStart(2, '0') : dialValue}</button>
          })}
        </div>
        <div className="session-clock-actions"><button type="button" onClick={() => setOpen(false)}>Cancel</button><button type="button" onClick={finish}>Done</button></div>
      </div>}
    </div>
  )
}

function App() {
  const auth = useAuth()
  const profileState = useProfile()
  const [location, setLocation] = useState(() => `${window.location.pathname}${window.location.search}${window.location.hash}`)
  const [demoMode, setDemoMode] = useState(() => window.localStorage.getItem('kalasetu-demo-mode') === 'true')
  const [activeDemoId, setActiveDemoId] = useState(() => window.localStorage.getItem('kalasetu-demo-account') || demoStudent.id)
  const [demoPickerOpen, setDemoPickerOpen] = useState(false)
  const [demoUsers, setDemoUsers] = useState(() => {
    try {
      const storedUsers = JSON.parse(window.localStorage.getItem('kalasetu-demo-accounts')) || {}
      const previousUser = JSON.parse(window.localStorage.getItem('kalasetu-demo-user'))
      return Object.fromEntries(demoAccounts.map((account) => {
        const stored = storedUsers[account.id] || (account.id === demoStudent.id ? previousUser : null) || {}
        const profile = { ...account, ...stored }
        profile.xp = Number.isInteger(profile.xp) ? profile.xp : account.xp
        return [account.id, profile]
      }))
    } catch { return Object.fromEntries(demoAccounts.map((account) => [account.id, account])) }
  })
  const [registeredUser, setRegisteredUser] = useState(() => {
    try { return JSON.parse(window.localStorage.getItem('kalasetu-user')) || null } catch { return null }
  })
  const [openRequests, setOpenRequests] = useState(initialOpenRequests)
  const [incomingRequests, setIncomingRequests] = useState(() => initialSwapRequests.filter((request) => request.direction === 'incoming'))
  const [outgoingRequests, setOutgoingRequests] = useState([])
  const [demoSwapRequests, setDemoSwapRequests] = useState(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem('kalasetu-demo-requests'))
      return Array.isArray(stored) ? stored : seedDemoRequests()
    } catch { return seedDemoRequests() }
  })
  const demoUser = demoUsers[activeDemoId] || demoStudent
  const backendProfile = profileState.profile
  const toAppSkill = (skill) => ({
    name: skill.skillName,
    level: skill.skillLevel,
    category: skill.category || 'Campus skill',
  })
  const backendUser = auth.user ? {
    id: auth.user.publicId,
    name: backendProfile?.name || auth.user.collegeEmail?.split('@')[0] || 'RNSIT student',
    email: auth.user.collegeEmail,
    verified: Boolean(auth.user.isEmailVerified ?? true),
    bio: backendProfile?.bio || '',
    canTeach: (backendProfile?.skillsToTeach || []).map(toAppSkill),
    wantsToLearn: (backendProfile?.skillsToLearn || []).map(toAppSkill),
    availability: Array.isArray(backendProfile?.availability) ? backendProfile.availability.join(', ') : (backendProfile?.availability || 'Flexible'),
    credits: backendProfile?.credits ?? backendProfile?.recognitionCredits ?? 0,
    recognitionCredits: backendProfile?.recognitionCredits ?? backendProfile?.credits ?? 0,
    completedSessions: backendProfile?.completedSessions ?? 0,
    xp: backendProfile?.xp ?? 0,
    rank: backendProfile?.rank || 'Curious Learner',
    feedbackTags: backendProfile?.feedbackTags || [],
  } : null
  const activeUser = demoMode ? demoUser : (auth.user ? backendUser : null)
  const navigate = (path) => {
    if (path.startsWith('/#')) {
      const hash = path.slice(1)
      window.history.pushState(null, '', path)
      setLocation(path)
      window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 0)
      return
    }
    window.history.pushState(null, '', path)
    setLocation(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  useEffect(() => {
    const syncLocation = () => setLocation(`${window.location.pathname}${window.location.search}${window.location.hash}`)
    window.addEventListener('popstate', syncLocation)
    return () => window.removeEventListener('popstate', syncLocation)
  }, [])
  useEffect(() => {
    const targetId = window.location.hash.slice(1)
    if (!targetId) return undefined
    const timer = window.setTimeout(() => document.getElementById(decodeURIComponent(targetId))?.scrollIntoView({ behavior: 'smooth' }), 80)
    return () => window.clearTimeout(timer)
  }, [location])
  useEffect(() => {
    if (demoMode) window.localStorage.setItem('kalasetu-demo-mode', 'true')
    else window.localStorage.removeItem('kalasetu-demo-mode')
  }, [demoMode])
  useEffect(() => {
    if (demoMode) window.localStorage.setItem('kalasetu-demo-requests', JSON.stringify(demoSwapRequests))
  }, [demoMode, demoSwapRequests])
  useEffect(() => {
    if (!demoMode) return
    window.localStorage.setItem('kalasetu-demo-account', activeDemoId)
    window.localStorage.setItem('kalasetu-demo-user', JSON.stringify(demoUser))
    window.localStorage.setItem('kalasetu-demo-accounts', JSON.stringify(demoUsers))
  }, [demoMode, activeDemoId, demoUser, demoUsers])
  useEffect(() => {
    if (registeredUser) window.localStorage.setItem('kalasetu-user', JSON.stringify(registeredUser))
    else window.localStorage.removeItem('kalasetu-user')
  }, [registeredUser])
  const toggleDemo = () => setDemoPickerOpen(true)
  const selectDemoAccount = (accountId) => {
    if (!demoUsers[accountId]) return
    setActiveDemoId(accountId)
    setDemoMode(true)
    setDemoPickerOpen(false)
    navigate('/dashboard')
  }
  const createAccount = (profile) => {
    setRegisteredUser(profile)
    setDemoMode(false)
    navigate('/dashboard')
  }
  const updateActiveUser = (profile) => demoMode ? setDemoUsers((current) => ({ ...current, [activeDemoId]: profile })) : setRegisteredUser(profile)
  const demoLogin = () => setDemoPickerOpen(true)
  const logout = async () => {
    if (auth.user && !(await auth.signOut())) return
    setDemoMode(false)
    setRegisteredUser(null)
    window.localStorage.removeItem('kalasetu-demo-mode')
    window.localStorage.removeItem('kalasetu-demo-user')
    window.localStorage.removeItem('kalasetu-demo-account')
    window.localStorage.removeItem('kalasetu-demo-accounts')
    window.localStorage.removeItem('kalasetu-demo-requests')
    window.localStorage.removeItem('kalasetu-user')
    setActiveDemoId(demoStudent.id)
    setDemoUsers(Object.fromEntries(demoAccounts.map((account) => [account.id, account])))
    setDemoSwapRequests(seedDemoRequests())
    navigate('/')
  }
  const proposeSwap = (request) => {
    if (!demoMode || !activeUser) {
      setOutgoingRequests((current) => [request, ...current])
      return
    }
    setDemoSwapRequests((current) => [{
      ...request,
      id: `demo-request-${Date.now()}`,
      status: 'pending',
      requesterId: activeUser.id,
      recipientId: request.studentId,
      requesterName: activeUser.name,
      recipientName: request.studentName,
      isDemoNotification: true,
      createdAt: new Date().toISOString(),
    }, ...current])
  }
  const updateDemoRequest = (requestId, status) => setDemoSwapRequests((current) => current.map((request) => request.id === requestId ? { ...request, status, isDemoNotification: false } : request))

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
  const [requestDateTimeError, setRequestDateTimeError] = useState('')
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

  const currentPath = location.split('?')[0].split('#')[0] || '/'
  const studentRoute = currentPath.match(/^\/student\/([^/]+)$/)
  if (currentPath !== '/') {
    const page = currentPath === '/auth'
      ? <BackendAuthPage key={location} navigate={navigate} />
      : currentPath === '/explore'
        ? auth.user && !demoMode
          ? <BackendExplorePage navigate={navigate} />
          : <ExplorePage user={activeUser} navigate={navigate} openRequests={openRequests} setOpenRequests={setOpenRequests} />
        : currentPath === '/dashboard'
          ? activeUser
            ? <DashboardPage user={activeUser} onUpdateUser={updateActiveUser} demoMode={demoMode} backendMode={Boolean(auth.user && !demoMode)} demoRequests={demoSwapRequests} onUpdateDemoRequest={updateDemoRequest} incomingRequests={incomingRequests} setIncomingRequests={setIncomingRequests} outgoingRequests={outgoingRequests} setOutgoingRequests={setOutgoingRequests} />
            : <section className="app-page page-width not-found-page"><div className="auth-card dashboard-gate"><span className="section-kicker">RNSIT STUDENT SPACE</span><h1>Sign in to open your dashboard.</h1><p>Use your campus account, or switch on Demo Mode to explore with a sample student profile.</p><button className="button" type="button" onClick={() => navigate('/auth?mode=signin')}>Continue to sign in <span>↗</span></button></div></section>
          : studentRoute
            ? <StudentProfilePage studentId={decodeURIComponent(studentRoute[1])} user={activeUser} navigate={navigate} onPropose={proposeSwap} />
            : <section className="app-page page-width not-found-page"><span className="section-kicker">KALASETU</span><h1>That page isn’t here.</h1><button className="button" type="button" onClick={() => navigate('/')}>Back home <span>↗</span></button></section>
    return <main id="page-content" className="routed-app-shell">
      <div className="hobby-symbol-field" aria-hidden="true">{[['♫','7%','12%','0s'],['✿','88%','9%','-3s'],['⌘','93%','27%','-8s'],['✎','4%','34%','-5s'],['⚽','96%','47%','-11s'],['◎','8%','58%','-2s'],['♟','91%','68%','-9s'],['✦','3%','78%','-6s'],['♧','84%','88%','-1s']].map(([symbol,left,top,delay],index)=><span key={`${symbol}-${index}`} className={`hobby-symbol hobby-symbol-${index%3}`} style={{left,top,animationDelay:delay}}>{symbol}</span>)}</div>
      <FluidCursor />
      <div className="scroll-guide" aria-label="Page scroll position"><output className="scroll-guide-percent" aria-live="off">{String(scrollProgress).padStart(2,'0')}<span>%</span></output><div className="scroll-guide-track" role="scrollbar" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={scrollProgress} aria-controls="page-content" aria-label="Page scroll position" tabIndex={0} onPointerDown={(event)=>{scrollDragRef.current=true;event.currentTarget.setPointerCapture(event.pointerId);scrollTrackRatio(event)}} onPointerMove={(event)=>{if(scrollDragRef.current)scrollTrackRatio(event)}} onPointerUp={()=>{scrollDragRef.current=false}} onPointerCancel={()=>{scrollDragRef.current=false}} onKeyDown={handleScrollTrackKeyDown}><span className="scroll-guide-thumb" style={{top:`calc(${scrollProgress}% - ${scrollProgress*.18}px)`}} /></div></div>
      <AppNav user={activeUser} demoMode={demoMode} demoPickerOpen={demoPickerOpen} onToggleDemo={toggleDemo} onLogout={logout} navigate={navigate} />
      {page}
      <footer className="footer page-width routed-footer"><a className="brand" href="/" onClick={(event)=>{event.preventDefault();navigate('/')}}><BrandMark /><span>KalaSetu</span></a><span>A little skill from you. A new world for someone else.</span><span className="footer-link">Your campus, your community <span>✳</span></span></footer>
      <DemoAccountPicker open={demoPickerOpen} accounts={demoAccounts.map((account) => demoUsers[account.id] || account)} selectedId={activeDemoId} onSelect={selectDemoAccount} onClose={() => setDemoPickerOpen(false)} />
    </main>
  }

  return (
    <main id="page-content" className="landing-app-shell">
      <div className="hobby-symbol-field" aria-hidden="true">
        {[
          ['♫', '7%', '12%', '0s'], ['✿', '88%', '9%', '-3s'], ['⌘', '93%', '27%', '-8s'],
          ['✎', '4%', '34%', '-5s'], ['⚽', '96%', '47%', '-11s'], ['◎', '8%', '58%', '-2s'],
          ['♟', '91%', '68%', '-9s'], ['✦', '3%', '78%', '-6s'], ['♧', '84%', '88%', '-1s'],
          ['◌', '15%', '94%', '-10s'], ['♫', '76%', '39%', '-4s'], ['✿', '24%', '48%', '-7s'],
        ].map(([symbol, left, top, delay], index) => <span key={`${symbol}-${index}`} className={`hobby-symbol hobby-symbol-${index % 3}`} style={{ left, top, animationDelay: delay }}>{symbol}</span>)}
      </div>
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
      <AppNav user={activeUser} demoMode={demoMode} demoPickerOpen={demoPickerOpen} onToggleDemo={toggleDemo} onLogout={logout} navigate={navigate} />

      {savedProfile && (
        <motion.div className="profile-save-notice page-width" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <span className="profile-save-check">✓</span>
          <span><strong>Skill profile preview saved</strong><small>{savedProfile.teaches} · {savedProfile.teachLevel} <span aria-hidden="true">↔</span> {savedProfile.wantsToLearn} · {savedProfile.learnLevel}</small></span>
          <button type="button" onClick={() => setActiveModal('profile')}>Edit profile</button>
        </motion.div>
      )}

      <section className="hero page-width" id="home">
        <div className="hero-stickers" aria-hidden="true">
          <span className="hero-sticker sticker-music">♫ Acoustic guitar</span>
          <span className="hero-sticker sticker-dance">✳ Contemporary dance</span>
          <span className="hero-sticker sticker-art">✎ Watercolour</span>
          <span className="hero-sticker sticker-tech">⌘ Reel editing</span>
        </div>
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }}>
          <div className="eyebrow"><span className="eyebrow-dot" /> A little closer to what you love</div>
          <h1>Learn something new.<br /><em>Teach something you love.</em></h1>
          <p className="hero-description">Find your people, exchange skills, and grow together — right here in your campus community.</p>
          <div className="hero-actions">
            <button className="button" type="button" onClick={() => navigate('/explore')}>Find your next skill <span>↗</span></button>
            <a className="text-link" href="#how-it-works">How KalaSetu works <span>↓</span></a>
          </div>
          <div className="local-note"><span className="pin">⌖</span><span><strong>Close to campus, made for community</strong><small>Accept and end sessions within the 5 km RNSIT campus zone</small></span></div>
        </motion.div>

        <div className="showcase-row" aria-label="Example of a campus skill exchange">
          <span className="showcase-bridge" aria-hidden="true" />
          <motion.article className="showcase-card showcase-left" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.65 }} whileHover={{ y: -7 }}>
            <div className="showcase-card-head"><span className="showcase-icon">♫</span><span className="showcase-tag">CAN TEACH</span></div>
            <span className="card-kicker">A SKILL TO SHARE</span>
            <h3>Acoustic guitar</h3>
            <SkillLevel level="Intermediate" />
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
            <SkillLevel level="Beginner" />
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
              <motion.article className={`match-card match-${match.category.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={match.name} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.24 }}>
                <div className="match-card-top"><span className={`avatar ${match.avatar}`}>{match.initial}</span><span className="match-distance">⌖ {match.distance}</span></div>
                <div className="match-person"><h3>{match.name}</h3><span>{match.availability}</span></div>
                <div className="match-skill"><span className="match-label">CAN TEACH</span><strong>{match.teaches}</strong><span className="match-level">{match.level}</span><SkillLevel level={match.level} /></div>
                <div className="match-skill wants"><span className="match-label">HOPES TO LEARN</span><strong>{match.wants}</strong></div>
                <span className="match-category">{match.category}</span>
                <button className="match-card-action" type="button" onClick={() => navigate(`/student/${match.id}`)}>View exchange <span>↗</span></button>
              </motion.article>
            ))}
          </AnimatePresence>
          {visibleMatches.length === 0 && <div className="empty-matches"><span>✳</span><h3>No example matches yet</h3><p>Try another skill or category.</p><button type="button" className="text-link" onClick={() => { setActiveCategory('All skills'); setSkillSearch('') }}>Clear filters ↗</button></div>}
        </motion.div>
      </section>

      <section className="how page-width" id="how-it-works">
        <div className="how-heading"><span className="section-kicker">SIMPLE, HUMAN, LOCAL</span><h2>Learning is better<br />when it goes both ways.</h2><p>No fees to book. Just people sharing what they love, building skills and community along the way.</p><button className="button button-light" type="button" onClick={() => navigate('/auth?mode=signup')}>Get started <span>↗</span></button></div>
        <div className="steps">
          <article className="step"><span className="step-number">01</span><div><h3>Put your skills out there</h3><p>Tell the community what you can teach and what you’re excited to learn.</p></div><span className="step-symbol">✳</span></article>
          <article className="step"><span className="step-number">02</span><div><h3>Find your kind of match</h3><p>Browse people, skill levels and availability across your campus community.</p></div><span className="step-symbol">⌕</span></article>
          <article className="step"><span className="step-number">03</span><div><h3>Meet, learn, share feedback</h3><p>Arrange a session together and celebrate what you learned from each other.</p></div><span className="step-symbol">↗</span></article>
        </div>
      </section>

      <footer className="footer page-width" id="join">
        <a className="brand" href="#home"><BrandMark /><span>KalaSetu</span></a>
        <span>A little skill from you. A new world for someone else.</span>
        <button className="footer-link footer-link-button" id="sign-in" type="button" onClick={() => navigate('/auth?mode=signin')}>Sign in to your campus community <span>↗</span></button>
      </footer>

      <DemoAccountPicker open={demoPickerOpen} accounts={demoAccounts.map((account) => demoUsers[account.id] || account)} selectedId={activeDemoId} onSelect={selectDemoAccount} onClose={() => setDemoPickerOpen(false)} />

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
                <div className="exchange-local-note"><span>⌖</span><span><strong>Within the campus community</strong><small>Accept and end-location checks happen within 5 km of RNSIT.</small></span></div>
                <Suspense fallback={<div className="campus-map-loading">Preparing the campus map…</div>}><CampusExchangeMap match={selectedMatch} /></Suspense>
                {!requestPrepared && !showProposalForm && <button className="button profile-submit" type="button" onClick={() => setShowProposalForm(true)}>Propose a session <span>↗</span></button>}
                {showProposalForm && <form className="session-proposal-form" onSubmit={(event) => { event.preventDefault(); if (!requestDraft.date || !requestDraft.time) { setRequestDateTimeError('Choose both a date and time for your session.'); return } setRequestDateTimeError(''); setRequestPrepared(true); setShowProposalForm(false) }}>
                  <div><strong>Suggest a time to learn together</strong><small>Choose a time and a place you both agree on.</small></div>
                  <div className="session-proposal-fields">
                    <SessionDatePicker value={requestDraft.date} onChange={(date) => { setRequestDraft((current) => ({ ...current, date })); setRequestDateTimeError('') }} />
                    <SessionTimePicker value={requestDraft.time} onChange={(time) => { setRequestDraft((current) => ({ ...current, time })); setRequestDateTimeError('') }} />
                    {requestDateTimeError && <p className="profile-form-message session-picker-error" role="alert">{requestDateTimeError}</p>}
                    <label className="profile-field profile-field-wide">Meeting place<input type="text" placeholder="e.g., RNSIT library or a nearby park" value={requestDraft.place} onChange={(event) => setRequestDraft((current) => ({ ...current, place: event.target.value }))} maxLength={80} required /></label>
                  </div>
                  <small className="session-zone-hint">Session location is agreed between you. The recipient accepts on campus, and both students confirm their location at the scheduled end.</small>
                  <div className="session-proposal-actions"><button className="button profile-submit" type="submit">Preview request <span>↗</span></button><button className="session-cancel" type="button" onClick={() => setShowProposalForm(false)}>Cancel</button></div>
                </form>}
                {requestPrepared && <div className="request-tracker" role="status">
                  <div className="request-tracker-heading"><span className="section-kicker">SESSION REQUEST · LOCAL PREVIEW</span><span className="request-status-pill">Awaiting response</span></div>
                  <strong className="request-tracker-title">Proposed session with {selectedMatch.name}</strong>
                  <div className="request-session-summary"><span>◷ {new Date(`${requestDraft.date}T${requestDraft.time}`).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span><span>⌖ {requestDraft.place}</span></div>
                  <div className="request-tracker-steps"><span className="is-complete"><i>✓</i> Request prepared</span><span className="is-current"><i>02</i> Waiting for their response</span><span><i>03</i> Recipient accepts on campus</span><span><i>04</i> Both confirm campus location at the end</span></div>
                  <button className="request-edit-button" type="button" onClick={() => { setRequestPrepared(false); setShowProposalForm(true) }}>Edit proposal</button>
                </div>}
                <p className="profile-demo-note">Preview only: requests, responses, location checks, and feedback are not connected to a service here.</p>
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
                <DropdownSelect fieldId="teach-level" label="My level" value={profileDraft.teachLevel} options={levelOptions} onChange={(teachLevel) => setProfileDraft((current) => ({ ...current, teachLevel }))} />
                <label className="profile-field">I want to learn
                  <input type="text" placeholder="e.g. Dancing" value={profileDraft.wantsToLearn} onChange={updateProfile('wantsToLearn')} required />
                </label>
                <DropdownSelect fieldId="learn-level" label="My level" value={profileDraft.learnLevel} options={levelOptions} onChange={(learnLevel) => setProfileDraft((current) => ({ ...current, learnLevel }))} />
                <DropdownSelect fieldId="availability" label="When are you usually free?" value={profileDraft.availability} placeholder="Select your availability" options={availabilityOptions} error={availabilityError} onChange={(availability) => { setProfileDraft((current) => ({ ...current, availability })); setAvailabilityError('') }} />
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
