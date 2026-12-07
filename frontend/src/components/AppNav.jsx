function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><path d="M8 14.5h10.5a6.5 6.5 0 0 1 0 13H14a6 6 0 0 1 0-12h2" /><path d="M32 25.5H21.5a6.5 6.5 0 0 1 0-13H26a6 6 0 0 1 0 12h-2" /></svg></span>
}

export default function AppNav({ user, demoMode, demoPickerOpen, onToggleDemo, onLogout, navigate }) {
  const go = (event, path) => {
    event.preventDefault()
    navigate(path)
  }

  return <header className="topbar page-width app-nav">
    <a className="brand" href="/" aria-label="KalaSetu home" onClick={(event) => go(event, '/')}><BrandMark /><span>KalaSetu</span></a>
    <nav className="main-nav" aria-label="Main navigation">
      <a href="/explore" aria-current={window.location.pathname === '/explore' ? 'page' : undefined} onClick={(event) => go(event, '/explore')}>Explore skills</a>
      <a href="/#how-it-works" aria-current={window.location.hash === '#how-it-works' ? 'page' : undefined} onClick={(event) => go(event, '/#how-it-works')}>How it works</a>
      {user && <a href="/dashboard" aria-current={window.location.pathname === '/dashboard' ? 'page' : undefined} onClick={(event) => go(event, '/dashboard')}>Dashboard</a>}
    </nav>
    <div className="nav-actions">
      <button className={`demo-mode-toggle ${demoMode ? 'is-on' : ''}`} type="button" aria-label={demoMode ? 'Choose a different demo student account' : 'Choose a demo student account'} aria-haspopup="dialog" aria-expanded={demoPickerOpen} aria-pressed={demoMode} onClick={onToggleDemo}>
        <span className="demo-toggle-dot" /> Demo Mode
      </button>
      {user ? <>
        <button className="nav-user-label" type="button" onClick={() => navigate('/dashboard')}>{user.name}</button>
        <button className="nav-logout" type="button" onClick={onLogout}>Log out</button>
      </> : <>
        <button className="sign-in" type="button" onClick={() => navigate('/auth?mode=signin')}>Sign in</button>
        <button className="button button-small" type="button" onClick={() => navigate('/auth?mode=signup')}>Join the community <span>↗</span></button>
      </>}
    </div>
  </header>
}
