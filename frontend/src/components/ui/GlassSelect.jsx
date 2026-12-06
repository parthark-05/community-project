import { useEffect, useRef, useState } from 'react'

export default function GlassSelect({ fieldId, label, value, placeholder, options, onChange, error }) {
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
