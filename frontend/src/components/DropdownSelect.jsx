import { useEffect, useRef, useState } from 'react'

const normalizeOption = (option) => typeof option === 'string' ? { label: option } : { ...option, label: option.label ?? option.name }

export default function DropdownSelect({ fieldId, label, value, placeholder = 'Choose an option', options = [], onChange, error, className = '' }) {
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const normalizedOptions = options.map(normalizeOption)
  const selectedIndex = normalizedOptions.findIndex((option) => option.label === value)

  useEffect(() => {
    if (!open) return undefined
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const closeEscape = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeEscape)
    optionRefs.current[Math.max(selectedIndex, 0)]?.focus()
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeEscape)
    }
  }, [open, selectedIndex])

  const moveOptionFocus = (event, index) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const next = (index + direction + normalizedOptions.length) % normalizedOptions.length
    optionRefs.current[next]?.focus()
  }

  const toggleMenu = () => {
    if (!open && rootRef.current) {
      const bounds = rootRef.current.getBoundingClientRect()
      const menuHeight = Math.min(normalizedOptions.length * 48 + 18, window.innerHeight * 0.45)
      setOpenUp(window.innerHeight - bounds.bottom < menuHeight && bounds.top > window.innerHeight - bounds.bottom)
    }
    setOpen((current) => !current)
  }

  return <div className={`profile-field glass-select-field ${className}`} ref={rootRef}>
    <span id={`${fieldId}-label`}>{label}</span>
    <button ref={triggerRef} className="glass-select-trigger" type="button" aria-labelledby={`${fieldId}-label`} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${fieldId}-options`} aria-invalid={Boolean(error)} onClick={toggleMenu} onKeyDown={(event) => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!open) toggleMenu() }
    }}>
      <span>{normalizedOptions.find((option) => option.label === value)?.label || placeholder}</span>
      <span className={`glass-select-chevron ${open ? 'is-open' : ''}`} aria-hidden="true">⌄</span>
    </button>
    {open && <div className={`glass-select-menu ios27-select-menu ${openUp ? 'opens-up' : ''}`} id={`${fieldId}-options`} role="listbox" aria-labelledby={`${fieldId}-label`}>
      {normalizedOptions.map((option, index) => <button ref={(node) => { optionRefs.current[index] = node }} className={`glass-select-option ios27-select-option ${index === selectedIndex ? 'is-selected' : ''}`} type="button" role="option" aria-selected={index === selectedIndex} key={`${option.label}-${index}`} onKeyDown={(event) => moveOptionFocus(event, index)} onClick={() => { onChange(option.label); setOpen(false); triggerRef.current?.focus() }}>
        {option.icon && <span className="glass-select-option-icon">{option.icon}</span>}
        <span>{option.label}</span>{index === selectedIndex && <span className="glass-select-option-check">✓</span>}
      </button>)}
    </div>}
    {error && <span className="profile-field-error" role="alert">{error}</span>}
  </div>
}
