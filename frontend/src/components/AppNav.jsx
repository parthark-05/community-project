import { useEffect, useRef, useState } from 'react'
import ComplaintPanel from './ComplaintPanel.jsx'
function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><path d="M8 14.5h10.5a6.5 6.5 0 0 1 0 13H14a6 6 0 0 1 0-12h2" /><path d="M32 25.5H21.5a6.5 6.5 0 0 1 0-13H26a6 6 0 0 1 0 12h-2" /></svg></span>
}

export default function AppNav({ user, demoMode, demoPickerOpen, onToggleDemo, onLogout, navigate }) {
  const [complaintOpen, setComplaintOpen] = useState(false)
  const complaintDialog = useRef(null)
  useEffect(() => {
    const dialog = complaintDialog.current
    if (complaintOpen && dialog && !dialog.open) dialog.showModal()
    else if (!complaintOpen && dialog?.open) dialog.close()
  }, [complaintOpen])

  const go = (event, path) => {
    event.preventDefault()
    navigate(path)
  }

  return <header className="topbar page-width app-nav">
    <a className="brand" href="/" aria-label="KalaSetu home" onClick={(event) => go(event, '/')}><BrandMark /><span>KalaSetu</span></a>
    <nav className="main-nav" aria-label="Main navigation">
      <div className="main-nav-links">
      <a href="/explore" aria-current={window.location.pathname === '/explore' ? 'page' : undefined} onClick={(event) => go(event, '/explore')}>Explore skills</a>
      <a href="/#how-it-works" aria-current={window.location.hash === '#how-it-works' ? 'page' : undefined} onClick={(event) => go(event, '/#how-it-works')}>How it works</a>
      {user && <a href="/dashboard" aria-current={window.location.pathname === '/dashboard' ? 'page' : undefined} onClick={(event) => go(event, '/dashboard')}>Dashboard</a>}
      </div>
    </nav>
    <div className="nav-actions">
      {user ? <>
        <button className="nav-user-label" type="button" onClick={() => navigate('/dashboard')}>{user.name}</button>
        <button className="nav-logout" type="button" onClick={onLogout}>Log out</button>
      </> : <>
        <button className="sign-in" type="button" onClick={() => navigate('/auth?mode=signin')}>Sign in</button>
        <button className="button button-small" type="button" onClick={() => navigate('/auth?mode=signup')}>Join the community <span>↗</span></button>
      </>}
    </div>
    {user && <button className="complaint-shortcut" type="button" aria-label="Raise a complaint?" onClick={() => setComplaintOpen(true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 2.8 19h18.4L12 3Z" /><path d="M12 9v4.5M12 16.5h.01" /></svg>
      <span className="complaint-tooltip" role="tooltip">Raise a complaint?</span>
    </button>}
    {user && <dialog className="complaint-dialog" ref={complaintDialog} onClose={() => setComplaintOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setComplaintOpen(false) }}>
      <div className="complaint-dialog-content">
        <button type="button" className="complaint-dialog-close" aria-label="Close complaint form" onClick={() => setComplaintOpen(false)}>×</button>
        {complaintOpen && <ComplaintPanel />}
      </div>
    </dialog>}
  </header>
}
