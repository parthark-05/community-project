import { useEffect, useState } from 'react'
import AuthFlow from '../components/auth/AuthFlow.jsx'
import ProfileForm from '../components/profile/ProfileForm.jsx'
import { useAuth } from '../auth/useAuth.js'
import { useProfile } from '../profile/useProfile.js'

export default function BackendAuthPage({ navigate }) {
  const { status, user } = useAuth()
  const { status: profileStatus } = useProfile()
  const [mode, setMode] = useState(() => new URLSearchParams(window.location.search).get('mode') === 'signin' ? 'signin' : 'signup')
  const [stage, setStage] = useState('account')

  useEffect(() => {
    if (!user) return
    if (user.profileCompleted) navigate('/dashboard')
    else setStage('profile')
  }, [user?.publicId, user?.profileCompleted])

  const switchMode = (nextMode) => {
    setMode(nextMode)
    const nextUrl = new URL(window.location.href)
    nextUrl.searchParams.set('mode', nextMode)
    window.history.replaceState(null, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`)
  }

  const completeSignIn = (signedInUser) => {
    if (signedInUser.profileCompleted) navigate('/dashboard')
    else setStage('profile')
  }

  return (
    <section className="app-page auth-page page-width">
      <div className="page-intro">
        <span className="section-kicker">YOUR CAMPUS SKILL COMMUNITY</span>
        <h1>{stage === 'profile' ? 'A little about your skills.' : mode === 'signup' ? 'Find your people at RNSIT.' : 'Welcome back.'}</h1>
        <p>Use your campus email to join a community that learns by sharing.</p>
      </div>
      <div className="auth-card backend-auth-card">
        {status === 'loading' && !user ? <p role="status">Checking your campus session…</p> : stage === 'profile' ? (
          profileStatus === 'loading' ? <p role="status">Loading your skill profile…</p> : <ProfileForm onSaved={() => navigate('/dashboard')} />
        ) : (
          <AuthFlow key={mode} mode={mode} onSwitchMode={switchMode} onDone={completeSignIn} />
        )}
      </div>
    </section>
  )
}
