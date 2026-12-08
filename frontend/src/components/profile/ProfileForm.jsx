import { useRef, useState } from 'react'
import { ApiError } from '../../services/api.js'
import { useProfile } from '../../profile/useProfile.js'
import GlassSelect from '../ui/GlassSelect.jsx'
import './profile.css'

// These mirror backend/src/utils/profileRules.js. The server checks them again.
const SKILL_LEVELS = [
  { label: 'Beginner', icon: '◌' },
  { label: 'Intermediate', icon: '◉' },
  { label: 'Advanced', icon: '✦' },
]
const AVAILABILITY = ['Weekday mornings', 'Weekday evenings', 'Weekends', 'Flexible']
const LIMITS = { name: [2, 60], bio: 300, skillName: [2, 50], skills: 10 }

let nextRowId = 0
const newRow = (skill = {}) => ({ id: ++nextRowId, skillName: skill.skillName ?? '', skillLevel: skill.skillLevel ?? 'Beginner' })

const startingValues = (profile) => ({
  name: profile?.name ?? '',
  bio: profile?.bio ?? '',
  teach: profile?.skillsToTeach?.length ? profile.skillsToTeach.map(newRow) : [newRow()],
  learn: profile?.skillsToLearn?.length ? profile.skillsToLearn.map(newRow) : [newRow()],
  availability: profile?.availability ?? [],
})

const tidy = (text) => text.replace(/\s+/g, ' ').trim()
const skillsOf = (rows) => rows.map((row) => ({ skillName: tidy(row.skillName), skillLevel: row.skillLevel }))

// What would be sent for the current form values
const toFields = (values) => ({
  name: tidy(values.name),
  bio: values.bio.trim(),
  skillsToTeach: skillsOf(values.teach),
  skillsToLearn: skillsOf(values.learn),
  availability: AVAILABILITY.filter((option) => values.availability.includes(option)),
})

function checkSkills(skills, field, errors) {
  const seen = new Set()
  skills.forEach((skill, index) => {
    const path = `${field}[${index}].skillName`
    const [min, max] = LIMITS.skillName
    if (skill.skillName.length < min || skill.skillName.length > max) errors[path] = `Use ${min} to ${max} characters.`
    else if (seen.has(skill.skillName.toLowerCase())) errors[path] = 'Each skill can only be listed once.'
    seen.add(skill.skillName.toLowerCase())
  })
}

function checkFields(fields) {
  const errors = {}
  const [min, max] = LIMITS.name
  if (fields.name.length < min || fields.name.length > max) errors.name = `Use ${min} to ${max} characters.`
  if (fields.bio.length > LIMITS.bio) errors.bio = `Keep it to ${LIMITS.bio} characters or fewer.`
  checkSkills(fields.skillsToTeach, 'skillsToTeach', errors)
  checkSkills(fields.skillsToLearn, 'skillsToLearn', errors)
  if (fields.availability.length === 0) errors.availability = 'Choose at least one time you are usually free.'
  return errors
}

// Turns the server's [{ field, message }] list into the same shape the form uses
const fromServer = (errors) => Object.fromEntries((errors ?? []).map(({ field, message }) => [field, message]))

function SkillRows({ title, hint, field, rows, onChange, errors, disabled }) {
  const update = (id, change) => onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)))
  return (
    <fieldset className="profile-field profile-field-wide profile-skills" disabled={disabled}>
      <legend>{title}</legend>
      <small>{hint}</small>
      {rows.map((row, index) => {
        const error = errors[`${field}[${index}].skillName`] || errors[`${field}[${index}].skillLevel`]
        return (
          <div className="profile-skill-row" key={row.id}>
            <label className="profile-field">
              <span className="profile-sr-only">{title} {index + 1}</span>
              <input type="text" placeholder="e.g. Guitar" maxLength={LIMITS.skillName[1] + 20} value={row.skillName} aria-invalid={Boolean(error)} onChange={(event) => update(row.id, { skillName: event.target.value })} />
            </label>
            <GlassSelect fieldId={`${field}-${row.id}`} label="Level" value={row.skillLevel} options={SKILL_LEVELS} onChange={(skillLevel) => update(row.id, { skillLevel })} />
            <button className="profile-skill-remove" type="button" aria-label={`Remove ${title} ${index + 1}`} disabled={rows.length === 1} onClick={() => onChange(rows.filter((item) => item.id !== row.id))}>×</button>
            {error && <span className="profile-field-error profile-skill-error" role="alert">{error}</span>}
          </div>
        )
      })}
      {errors[field] && <span className="profile-field-error" role="alert">{errors[field]}</span>}
      {rows.length < LIMITS.skills && <button className="profile-skill-add" type="button" onClick={() => onChange([...rows, newRow()])}>+ Add another</button>}
    </fieldset>
  )
}

// Create (first time) or edit the signed-in member's profile. `onSaved` runs after a
// successful save with 'created' or 'updated'.
export default function ProfileForm({ onSaved, onCancel }) {
  const { profile, save } = useProfile()
  const creating = !profile?.profileCompleted
  const [values, setValues] = useState(() => startingValues(profile))
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  const set = (field) => (value) => { setValues((current) => ({ ...current, [field]: value })); setMessage('') }
  const toggleSlot = (option) => set('availability')(values.availability.includes(option) ? values.availability.filter((item) => item !== option) : [...values.availability, option])

  const submit = async (event) => {
    event.preventDefault()
    if (savingRef.current) return
    const fields = toFields(values)
    const found = checkFields(fields)
    setErrors(found)
    if (Object.keys(found).length) {
      setMessage('Check the highlighted fields.')
      return
    }

    let body = fields
    if (!creating) {
      // Edits only send what changed
      const before = toFields(startingValues(profile))
      body = Object.fromEntries(Object.entries(fields).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])))
      if (Object.keys(body).length === 0) {
        setMessage('No changes to save yet.')
        return
      }
    }

    savingRef.current = true
    setSaving(true)
    setMessage('')
    try {
      await save(body, { creating })
      onSaved(creating ? 'created' : 'updated')
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 400) {
        const shown = fromServer(failure.errors)
        setErrors(shown)
        setMessage(Object.keys(shown).length ? failure.message : 'Some of those details are not allowed.')
      } else if (failure instanceof ApiError && failure.status === 401) {
        setMessage('Your session has ended. Please sign in again.')
      } else {
        setMessage(failure instanceof ApiError ? failure.message : 'Something went wrong. Please try again.')
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <span className="section-kicker">{creating ? 'START WITH WHAT YOU LOVE' : 'YOUR SKILL PROFILE'}</span>
      <h2 id="profile-dialog-title">{creating ? 'Create your skill profile' : 'Edit your profile'}</h2>
      <p className="profile-dialog-copy">Share what you can teach and what you’re excited to learn. {creating ? 'You can update this later.' : 'Only the details you change are saved.'}</p>

      <form className="profile-form" onSubmit={submit} noValidate>
        <label className="profile-field">Name
          <input type="text" autoComplete="name" placeholder="How classmates will see you" value={values.name} disabled={saving} aria-invalid={Boolean(errors.name)} onChange={(event) => set('name')(event.target.value)} />
          {errors.name && <span className="profile-field-error" role="alert">{errors.name}</span>}
        </label>
        <label className="profile-field profile-field-wide">About you (optional)
          <textarea rows={3} maxLength={LIMITS.bio + 50} placeholder="A line or two about you" value={values.bio} disabled={saving} aria-invalid={Boolean(errors.bio)} onChange={(event) => set('bio')(event.target.value)} />
          <small>{values.bio.length}/{LIMITS.bio}</small>
          {errors.bio && <span className="profile-field-error" role="alert">{errors.bio}</span>}
        </label>
        <SkillRows title="I can teach" hint="Add up to 10 skills." field="skillsToTeach" rows={values.teach} onChange={set('teach')} errors={errors} disabled={saving} />
        <SkillRows title="I want to learn" hint="Add up to 10 skills." field="skillsToLearn" rows={values.learn} onChange={set('learn')} errors={errors} disabled={saving} />
        <fieldset className="profile-field profile-field-wide profile-availability" disabled={saving}>
          <legend>When are you usually free?</legend>
          <div className="profile-chip-row">
            {AVAILABILITY.map((option) => (
              <button className={`profile-chip ${values.availability.includes(option) ? 'is-selected' : ''}`} type="button" key={option} aria-pressed={values.availability.includes(option)} onClick={() => toggleSlot(option)}>{option}</button>
            ))}
          </div>
          {errors.availability && <span className="profile-field-error" role="alert">{errors.availability}</span>}
        </fieldset>
        {creating && <p className="profile-setup-reward-note">Setting up at least one skill to teach and one to learn earns <strong>+15 XP</strong> and <strong>10 Welcome Credits</strong> from KalaSetu so you can thank your first instructor.</p>}
        {message && <p className="profile-form-message" role="alert">{message}</p>}
        <div className="profile-actions profile-field-wide">
          <button className="button profile-submit" type="submit" disabled={saving}>{saving ? 'Saving…' : creating ? 'Save my skill profile' : 'Save changes'} <span>↗</span></button>
          {!creating && <button className="session-cancel" type="button" disabled={saving} onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </>
  )
}
