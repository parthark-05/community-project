import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../services/api.js'
import {
  requestLoginCode,
  requestRegistrationCode,
  verifyLoginCode,
  verifyRegistrationCode,
} from '../../services/authService.js'
import { useAuth } from '../../auth/useAuth.js'
import './auth.css'

const EMAIL_PATTERN = /^[^\s@]+@rnsit\.ac\.in$/i
const CODE_LENGTH = 6

const COPY = {
  signup: {
    kicker: 'START WITH WHAT YOU LOVE',
    title: 'Join KalaSetu',
    intro: 'Enter your RNSIT college email. We will send a 6-digit code to confirm it is you. No password needed.',
    request: requestRegistrationCode,
    verify: verifyRegistrationCode,
    switchPrompt: 'Already a member?',
    switchLabel: 'Sign in',
    switchTo: 'signin',
  },
  signin: {
    kicker: 'REGISTERED MEMBERS',
    title: 'Sign in',
    intro: 'Enter your registered RNSIT college email. We will send a 6-digit code to sign you in. No password needed.',
    request: requestLoginCode,
    verify: verifyLoginCode,
    switchPrompt: 'New to KalaSetu?',
    switchLabel: 'Sign up',
    switchTo: 'signup',
  },
}

const formatWait = (seconds) => {
  const minutes = Math.floor(seconds / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  return `${minutes}:${rest}`
}

// Shown for any failure, without anything beyond what the server chose to say
const describeError = (error) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.')

// Two steps: ask for an email, then enter the code sent to it. Remount it (change its
// `key`) to start over. The one-time code is only ever held while it is being typed.
export default function AuthFlow({ mode, onSwitchMode, onDone }) {
  const copy = COPY[mode]
  const { signedIn } = useAuth()
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  // Wall-clock times (ms) after which a new code may be asked for, and the sent code expires
  const [resendAt, setResendAt] = useState(0)
  const [expiresAt, setExpiresAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const busyRef = useRef(false)
  const codeInputRef = useRef(null)

  useEffect(() => {
    if (step !== 'code') return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [step])

  useEffect(() => {
    if (step === 'code') codeInputRef.current?.focus()
  }, [step])

  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const expired = step === 'code' && expiresAt > 0 && now >= expiresAt

  // Runs one request at a time, so a double click or a second Enter does nothing
  const run = async (task) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await task()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const sendCode = (isResend) => run(async () => {
    try {
      const sent = await copy.request(email.trim())
      const at = Date.now()
      setNow(at)
      setResendAt(at + sent.resendAfterSeconds * 1000)
      setExpiresAt(at + sent.expiresInSeconds * 1000)
      setCode('')
      setInfo(isResend ? 'If this email can be used here, a new code is on its way.' : '')
      setStep('code')
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'OTP_RESEND_LIMIT') {
        // A code was asked for a moment ago, so the visitor may already have it
        const wait = Number(failure.data?.retryAfterSeconds) || 60
        const at = Date.now()
        setNow(at)
        setResendAt(at + wait * 1000)
        setExpiresAt(0)
        setInfo(`A code was sent recently. Enter it below, or request a new one in ${formatWait(wait)}.`)
        setStep('code')
        return
      }
      setError(describeError(failure))
    }
  })

  const submitEmail = (event) => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Use your official RNSIT email ending in @rnsit.ac.in.')
      return
    }
    sendCode(false)
  }

  const submitCode = (event) => {
    event.preventDefault()
    if (expired) {
      setError('That code has expired. Request a new one.')
      return
    }
    if (code.length !== CODE_LENGTH) {
      setError(`Enter the ${CODE_LENGTH}-digit code.`)
      return
    }
    run(async () => {
      try {
        const user = await copy.verify(email.trim(), code)
        signedIn(user)
        onDone(user)
      } catch (failure) {
        setCode('')
        setError(describeError(failure))
        codeInputRef.current?.focus()
      }
    })
  }

  const changeEmail = () => {
    setStep('email')
    setCode('')
    setError('')
    setInfo('')
  }

  return (
    <>
      <span className="section-kicker">{copy.kicker}</span>
      <h2 id="profile-dialog-title">{copy.title}</h2>

      {step === 'email' ? (
        <>
          <p className="profile-dialog-copy">{copy.intro}</p>
          <form className="profile-form signin-form" onSubmit={submitEmail} noValidate>
            <label className="profile-field profile-field-wide">RNSIT college email
              <input
                type="email"
                autoComplete="email"
                placeholder="you@rnsit.ac.in"
                value={email}
                disabled={busy}
                aria-invalid={Boolean(error)}
                onChange={(event) => { setEmail(event.target.value); setError('') }}
                required
              />
            </label>
            {error && <p className="profile-form-message auth-error" role="alert">{error}</p>}
            <button className="button profile-submit profile-field-wide" type="submit" disabled={busy}>
              {busy ? 'Sending code…' : 'Send me a code'} <span>↗</span>
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="profile-dialog-copy">
            If <strong className="auth-email">{email.trim()}</strong> can be used here, a {CODE_LENGTH}-digit code is on its way. Check your inbox, then enter it below.
          </p>
          <form className="profile-form signin-form" onSubmit={submitCode} noValidate>
            <label className="profile-field profile-field-wide">{CODE_LENGTH}-digit code
              <input
                ref={codeInputRef}
                className="auth-code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={CODE_LENGTH}
                placeholder="000000"
                value={code}
                disabled={busy}
                aria-invalid={Boolean(error)}
                onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)); setError('') }}
                required
              />
            </label>
            {info && !error && <p className="profile-form-message" role="status">{info}</p>}
            {expired && !error && <p className="profile-form-message auth-error" role="status">That code has expired. Request a new one.</p>}
            {error && <p className="profile-form-message auth-error" role="alert">{error}</p>}
            <button className="button profile-submit profile-field-wide" type="submit" disabled={busy || expired}>
              {busy ? 'Checking…' : mode === 'signup' ? 'Verify and join' : 'Verify and sign in'} <span>↗</span>
            </button>
          </form>
          <div className="auth-code-actions">
            <button className="signin-signup-link" type="button" disabled={busy || resendSeconds > 0} onClick={() => sendCode(true)}>
              {resendSeconds > 0 ? `Send a new code in ${formatWait(resendSeconds)}` : 'Send a new code'}
            </button>
            <button className="signin-signup-link" type="button" disabled={busy} onClick={changeEmail}>Use a different email</button>
          </div>
        </>
      )}

      <div className="signin-signup-prompt">
        <span>{copy.switchPrompt}</span>
        <button className="signin-signup-link" type="button" disabled={busy} onClick={() => onSwitchMode(copy.switchTo)}>{copy.switchLabel}</button>
      </div>
      <p className="profile-demo-note signin-note">We only use your college email to confirm you are a student. Never share your code with anyone.</p>
    </>
  )
}
