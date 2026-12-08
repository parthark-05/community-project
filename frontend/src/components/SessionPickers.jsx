import { useState } from 'react'

const toDateValue = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function SessionDatePicker({ value, onChange, label = 'Preferred date' }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => {
    const chosen = value ? new Date(`${value}T12:00:00`) : new Date()
    return new Date(chosen.getFullYear(), chosen.getMonth(), 1)
  })
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const lastDay = new Date(today)
  lastDay.setDate(lastDay.getDate() + 90)
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const days = Array.from({ length: 42 }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - firstWeekday + 1))
  const selected = value ? new Date(`${value}T12:00:00`) : null

  return <div className="profile-field session-picker-field">
    <span id="session-date-label">{label}</span>
    <button className="session-picker-trigger" type="button" aria-labelledby="session-date-label" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
      <span>{selected ? selected.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a date'}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M7.5 3v4M16.5 3v4M4 9h16" /></svg>
    </button>
    {open && <div className="session-date-popover" role="dialog" aria-label="Choose session date">
      <div className="session-calendar-heading"><strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong><div><button type="button" aria-label="Previous month" disabled={new Date(month.getFullYear(), month.getMonth() + 1, 0) < today} onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}>‹</button><button type="button" aria-label="Next month" disabled={new Date(month.getFullYear(), month.getMonth(), 1) > lastDay} onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}>›</button></div></div>
      <div className="session-calendar-grid session-calendar-weekdays" aria-hidden="true">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
      <div className="session-calendar-grid">{days.map((day, index) => {
        const dateValue = toDateValue(day)
        const isSelected = value === dateValue
        const isToday = dateValue === toDateValue(today)
        return <button key={`${dateValue}-${index}`} type="button" className={`${day.getMonth() === month.getMonth() ? '' : 'is-outside'} ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`} disabled={day < today || day > lastDay} aria-pressed={isSelected} onClick={() => { onChange(dateValue); setOpen(false) }}>{day.getDate()}</button>
      })}</div>
      <div className="session-calendar-footer"><button type="button" onClick={() => { onChange(''); setOpen(false) }}>Clear</button><button type="button" onClick={() => { onChange(toDateValue(today)); setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setOpen(false) }}>Today</button></div>
    </div>}
  </div>
}

export function SessionTimePicker({ value, onChange, label = 'Preferred start time' }) {
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState('hour')
  const [hour, setHour] = useState(12)
  const [minute, setMinute] = useState(0)
  const [period, setPeriod] = useState('PM')
  const currentHour = value ? Number(value.split(':')[0]) : null
  const currentMinute = value ? Number(value.split(':')[1]) : null
  const hour12 = currentHour === null ? '' : currentHour % 12 || 12
  const dialValues = stage === 'hour' ? Array.from({ length: 12 }, (_, index) => index + 1) : Array.from({ length: 12 }, (_, index) => index * 5)
  const dialPosition = stage === 'hour' ? hour % 12 : minute / 5

  const togglePicker = () => {
    const initialHour = currentHour ?? 17
    setHour(initialHour % 12 || 12)
    setMinute(currentMinute ?? 0)
    setPeriod(initialHour >= 12 ? 'PM' : 'AM')
    setStage('hour')
    setOpen((current) => !current)
  }
  const finish = () => {
    const hour24 = (hour % 12) + (period === 'PM' ? 12 : 0)
    onChange(`${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
    setOpen(false)
  }

  return <div className="profile-field session-picker-field">
    <span id="session-time-label">{label}</span>
    <button className="session-picker-trigger" type="button" aria-labelledby="session-time-label" aria-haspopup="dialog" aria-expanded={open} onClick={togglePicker}>
      <span>{value ? new Date(`2000-01-01T${value}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'Choose a time'}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
    </button>
    {open && <div className="session-clock-popover" role="dialog" aria-label="Choose session time">
      <div className="session-clock-readout"><div><button type="button" className={stage === 'hour' ? 'is-active' : ''} onClick={() => setStage('hour')}>{String(hour).padStart(2, '0')}</button><span>:</span><button type="button" className={stage === 'minute' ? 'is-active' : ''} onClick={() => setStage('minute')}>{String(minute).padStart(2, '0')}</button></div><div className="session-clock-period"><button type="button" className={period === 'AM' ? 'is-active' : ''} onClick={() => setPeriod('AM')}>AM</button><button type="button" className={period === 'PM' ? 'is-active' : ''} onClick={() => setPeriod('PM')}>PM</button></div></div>
      <div className="session-clock-dial" aria-label={stage === 'hour' ? 'Select hour' : 'Select minute'} onClick={(event) => {
        if (stage !== 'minute') return
        const rect = event.currentTarget.getBoundingClientRect()
        const angle = (Math.atan2(event.clientX - (rect.left + rect.width / 2), -(event.clientY - (rect.top + rect.height / 2))) * 180 / Math.PI + 360) % 360
        setMinute(Math.round(angle / 30) * 5 % 60)
      }}><span className="session-clock-hand" style={{ transform: `rotate(${dialPosition * 30}deg)` }} /><span className="session-clock-center" />{dialValues.map((number, index) => {
        const angle = index * 30 * Math.PI / 180
        const chosen = stage === 'hour' ? number === hour : number === minute
        return <button key={number} type="button" className={chosen ? 'is-selected' : ''} style={{ left: `${50 + Math.sin(angle) * 38}%`, top: `${50 - Math.cos(angle) * 38}%` }} onClick={() => { if (stage === 'hour') { setHour(number); setStage('minute') } else setMinute(number) }}>{stage === 'minute' ? String(number).padStart(2, '0') : number}</button>
      })}</div>
      <div className="session-clock-actions"><button type="button" onClick={() => setOpen(false)}>Cancel</button><button type="button" onClick={finish}>Done</button></div>
      {value && <span className="session-time-helper">Current selection: {hour12}:{String(currentMinute).padStart(2, '0')} {currentHour >= 12 ? 'PM' : 'AM'}</span>}
    </div>}
  </div>
}
