import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { getRankInfo } from '../utils/xpSystem.js'
import './demo-account-picker.css'

export default function DemoAccountPicker({ open, accounts, selectedId, onSelect, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    closeRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  return <AnimatePresence>
    {open && <motion.div className="demo-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.section className="demo-picker-card" role="dialog" aria-modal="true" aria-labelledby="demo-picker-title" aria-describedby="demo-picker-description" initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: .98 }} transition={{ duration: .2 }}>
        <div className="demo-picker-heading"><div><span className="section-kicker">INVIGILATOR PREVIEW</span><h2 id="demo-picker-title">Whose account should we show?</h2><p id="demo-picker-description">Choose a sample RNSIT student to preview KalaSetu. Demo profiles stay on this device.</p></div><button ref={closeRef} className="profile-close" type="button" aria-label="Close demo account picker" onClick={onClose}>×</button></div>
        <div className="demo-account-grid">
          {accounts.map((account) => {
            const rank = getRankInfo(account.xp ?? 0)
            const selected = account.id === selectedId
            return <button key={account.id} className={`demo-account-option ${selected ? 'is-selected' : ''}`} type="button" aria-pressed={selected} onClick={() => onSelect(account.id)}>
              <span className={`avatar ${account.avatar || 'avatar-lilac'}`}>{account.initial || account.name?.charAt(0)}</span>
              <span className="demo-account-copy"><strong>{account.name}</strong><small>{account.email}</small><span>{account.canTeach?.[0]?.name || 'Add a skill'} <i>↔</i> {account.wantsToLearn?.[0]?.name || 'Choose a skill'}</span></span>
              <span className="demo-account-rank" style={{ '--rank-accent': rank.color }}>{rank.rank}</span>
              <span className="demo-account-check" aria-hidden="true">{selected ? '✓' : '↗'}</span>
            </button>
          })}
        </div>
        <p className="demo-picker-note">Sample data only. Sign-in, messages, and session requests are not sent to a backend in demo mode.</p>
      </motion.section>
    </motion.div>}
  </AnimatePresence>
}
