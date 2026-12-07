import { useEffect, useState } from 'react'
import DropdownSelect from '../components/DropdownSelect.jsx'
import { skillCategories, skillLevels } from '../data/mockCampusData.js'
import { XP_PROFILE_SETUP_BONUS } from '../utils/xpSystem.js'

const emptySkill = () => ({ name: '', category: skillCategories[0].name, level: 'Beginner' })

function getPasswordStrength(value) {
  if (!value) return null
  const checks = [
    value.length >= 8,
    value.length >= 12,
    value.length >= 16,
    /[a-z]/.test(value) && /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ]
  const score = checks.filter(Boolean).length
  if (value.length < 12 || score <= 2) return { label: 'Weak', level: 'weak', score: 1 }
  if (value.length >= 16 && score >= 5) return { label: 'Strong', level: 'strong', score: 3 }
  return { label: 'Medium', level: 'medium', score: 2 }
}

function SkillEditor({ title, hint, skills, setSkills, showErrors }) {
  const update = (index, key, value) => setSkills((current) => current.map((skill, itemIndex) => itemIndex === index ? { ...skill, [key]: value } : skill))
  return <section className="onboarding-skill-card">
    <div className="onboarding-card-heading"><span className="section-kicker">{title}</span><small>{hint}</small></div>
    {skills.map((skill, index) => <div className="onboarding-skill-row" key={index}>
      <label className="profile-field">Skill name<input value={skill.name} onChange={(event) => update(index, 'name', event.target.value)} placeholder={title === 'CAN TEACH' ? 'e.g. Acoustic guitar' : 'e.g. Contemporary dance'} maxLength={48} aria-invalid={Boolean(showErrors && !skill.name.trim())} aria-describedby={showErrors && !skill.name.trim() ? `${title}-${index}-skill-error` : undefined} />{showErrors && !skill.name.trim() && <small className="profile-field-error" id={`${title}-${index}-skill-error`} role="alert">Add a skill name to continue.</small>}</label>
      <DropdownSelect fieldId={`${title === 'CAN TEACH' ? 'teach' : 'learn'}-category-${index}`} label="Category" value={skill.category} options={skillCategories} onChange={(value) => update(index, 'category', value)} />
      <DropdownSelect fieldId={`${title === 'CAN TEACH' ? 'teach' : 'learn'}-level-${index}`} label="Your level" value={skill.level} options={skillLevels} onChange={(value) => update(index, 'level', value)} />
      {skills.length > 1 && <button className="skill-row-remove" type="button" onClick={() => setSkills((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove skill ${index + 1}`}>×</button>}
    </div>)}
    {skills.length < 3 && <button className="subtle-action" type="button" onClick={() => setSkills((current) => [...current, emptySkill()])}>＋ Add another skill{' '}<small>({skills.length}/3)</small></button>}
  </section>
}

export default function AuthPage({ demoMode, currentUser, onDemoLogin, onCreateAccount, navigate }) {
  const startingMode = new URLSearchParams(window.location.search).get('mode') === 'signin' ? 'signin' : 'signup'
  const [mode, setMode] = useState(startingMode)
  const [step, setStep] = useState('account')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [teachSkills, setTeachSkills] = useState([emptySkill()])
  const [learnSkills, setLearnSkills] = useState([emptySkill()])
  const [message, setMessage] = useState('')
  const [showSkillErrors, setShowSkillErrors] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const passwordStrength = mode === 'signup' && step === 'account' ? getPasswordStrength(password) : null
  const verifiedCampusEmail = /^[^\s@]+@rnsit\.ac\.in$/i.test(email.trim())

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setMessage('')
    const nextUrl = new URL(window.location.href)
    nextUrl.searchParams.set('mode', nextMode)
    window.history.replaceState(null, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`)
  }

  useEffect(() => {
    const root = document.documentElement
    if (passwordStrength) root.dataset.passwordStrength = passwordStrength.level
    else delete root.dataset.passwordStrength
    return () => delete root.dataset.passwordStrength
  }, [passwordStrength?.level, mode, step])

  const submitAccount = (event) => {
    event.preventDefault()
    setMessage('')
    if (!verifiedCampusEmail) { setMessage('Use your RNSIT student email ending in @rnsit.ac.in.'); return }
    if (password.length < (mode === 'signup' ? 12 : 1)) { setMessage(mode === 'signup' ? 'Use a password with at least 12 characters.' : 'Enter your password.'); return }
    if (mode === 'signin') {
      if (demoMode) { onDemoLogin(); return }
      if (currentUser?.email?.toLowerCase() === email.trim().toLowerCase()) { navigate('/dashboard'); return }
      setMessage('This frontend preview has no connected account service. Turn on Demo Mode to explore the full flow.');
      return
    }
    if (!name.trim()) { setMessage('Add your name to continue.'); return }
    setStep('skills')
  }

  const submitProfile = (event) => {
    event.preventDefault()
    if (teachSkills.some((skill) => !skill.name.trim()) || learnSkills.some((skill) => !skill.name.trim())) {
      setShowSkillErrors(true)
      setMessage('')
      return
    }
    setShowSkillErrors(false)
    const hasTeachSkill = teachSkills.some((skill) => skill.name.trim())
    const hasLearnSkill = learnSkills.some((skill) => skill.name.trim())
    const setupXp = hasTeachSkill && hasLearnSkill ? XP_PROFILE_SETUP_BONUS : 0
    onCreateAccount({
      id: `student-${Date.now()}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      verified: false,
      bio: 'New KalaSetu member, ready to learn and share skills around campus.',
      canTeach: teachSkills.map((skill) => ({ ...skill, name: skill.name.trim() })),
      wantsToLearn: learnSkills.map((skill) => ({ ...skill, name: skill.name.trim() })),
      recognitionCredits: 10,
      credits: 10,
      completedSessions: 0,
      xp: setupXp,
      rank: 'Curious Learner',
      xpHistory: setupXp ? [{ id: `xp-profile-${Date.now()}`, amount: setupXp, reason: 'Profile setup bonus', createdAt: new Date().toISOString() }] : [],
      feedbackTags: [],
    })
  }

  return <section className="app-page auth-page page-width">
    <div className="page-intro"><span className="section-kicker">YOUR CAMPUS SKILL COMMUNITY</span><h1>{step === 'skills' ? 'A little about your skills.' : mode === 'signup' ? 'Find your people at RNSIT.' : 'Welcome back.'}</h1><p>Use your campus email to join a community that learns by sharing.</p></div>
    <div className={`auth-card ${passwordStrength ? `password-shake-${passwordStrength.level}` : ''}`}>
      {step === 'account' ? <>
        <div className="auth-mode-tabs" role="tablist" aria-label="Account action">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'is-active' : ''} onClick={() => changeMode('signup')}>Create account</button>
          <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'is-active' : ''} onClick={() => changeMode('signin')}>Sign in</button>
        </div>
        {mode === 'signup' && <div className="auth-step-line"><span className="is-current">01 <small>Campus account</small></span><i /><span>02 <small>Skill profile</small></span></div>}
        <form className="profile-form auth-form" noValidate onSubmit={submitAccount}>
          {mode === 'signup' && <label className="profile-field profile-field-wide">Your name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="How should campus friends find you?" maxLength={40} required /></label>}
          <label className="profile-field profile-field-wide">RNSIT college email
            <span className="verified-email-wrap"><input type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setMessage('') }} placeholder="you@rnsit.ac.in" required /><span className={`verified-email-badge ${verifiedCampusEmail ? 'is-verified' : ''}`}>{verifiedCampusEmail ? '✓ RNSIT email' : 'RNSIT only'}</span></span>
            <small>Campus address required. Email ownership verification is a backend step and is not simulated here.</small>
          </label>
          <div className="profile-field profile-field-wide">
            <label htmlFor="auth-password">Password</label>
            <div className="password-input-wrap">
              <input id="auth-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => { setPassword(event.target.value); setMessage('') }} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'At least 12 characters' : 'Your password'} required />
              <button className="password-visibility-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button>
            </div>
            {mode === 'signup' && <>
              <small id="auth-password-hint">Use a unique password with at least 12 characters.</small>
              {passwordStrength && <div className={`password-strength-meter is-${passwordStrength.level}`} role="meter" aria-label={`Password strength: ${passwordStrength.label}`} aria-valuemin="1" aria-valuemax="3" aria-valuenow={passwordStrength.score} aria-valuetext={passwordStrength.label}>
                <span className="password-strength-track" aria-hidden="true">{[1, 2, 3].map((bar) => <i className={bar <= passwordStrength.score ? 'is-active' : ''} key={bar} />)}</span>
                <strong>{passwordStrength.level === 'weak' ? '⚠ ' : passwordStrength.level === 'strong' ? '✓ ' : ''}{passwordStrength.label}</strong>
              </div>}
            </>}
          </div>
          {demoMode && mode === 'signin' && <p className="demo-info">Demo Mode is on. Sign in here to open the sample RNSIT student dashboard.</p>}
          {message && <p className="profile-form-message" role="alert">{message}</p>}
          <button className="button profile-submit profile-field-wide" type="submit">{mode === 'signup' ? 'Continue to skill profile' : 'Sign in'} <span>↗</span></button>
        </form>
      </> : <>
        <div className="auth-step-line"><span className="is-complete">01 <small>Campus account</small></span><i /><span className="is-current">02 <small>Skill profile</small></span></div>
        <form className="onboarding-form" noValidate onSubmit={submitProfile}>
          <div className="onboarding-grid">
            <SkillEditor title="CAN TEACH" hint="Share skills you feel ready to pass on." skills={teachSkills} setSkills={setTeachSkills} showErrors={showSkillErrors} />
            <SkillEditor title="WANT TO LEARN" hint="Pick something you are curious about." skills={learnSkills} setSkills={setLearnSkills} showErrors={showSkillErrors} />
          </div>
          <p className="demo-info">Setting up at least one skill to teach and one to learn earns <strong>+15 XP</strong> and <strong>10 Welcome Credits</strong> from KalaSetu so you can thank your first instructor.</p>
          {message && <p className="profile-form-message" role="alert">{message}</p>}
          <div className="onboarding-actions"><button className="subtle-action" type="button" onClick={() => { setStep('account'); setMessage('') }}>← Back</button><button className="button" type="submit">Create my skill profile <span>↗</span></button></div>
        </form>
      </>}
      <p className="profile-demo-note">Demo Mode uses sample student data. Real email checks and account creation need the backend.</p>
    </div>
    <button className="text-link auth-back-home" type="button" onClick={() => navigate('/')}>← Back to KalaSetu home</button>
  </section>
}
