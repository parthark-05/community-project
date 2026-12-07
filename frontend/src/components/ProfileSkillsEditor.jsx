import { useState } from 'react'
import DropdownSelect from './DropdownSelect.jsx'
import { skillCategories, skillLevels } from '../data/mockCampusData.js'
import './profile-skills-editor.css'

let nextSkillKey = 0
const createSkill = (skill = {}) => ({
  key: ++nextSkillKey,
  name: skill.name ?? '',
  category: skill.category ?? skillCategories[0].name,
  level: skill.level ?? skillLevels[0],
})

const createRows = (skills) => skills?.length ? skills.slice(0, 3).map(createSkill) : [createSkill()]

function SkillGroup({ title, description, skills, onChange, fieldPrefix, error }) {
  const updateSkill = (key, field, value) => onChange((current) => current.map((skill) => skill.key === key ? { ...skill, [field]: value } : skill))

  return <fieldset className="profile-skill-editor-group">
    <legend>{title}</legend>
    <p>{description}</p>
    <div className="profile-skill-editor-rows">
      {skills.map((skill, index) => <div className="profile-skill-editor-row" key={skill.key}>
        <label className="profile-field">
          <span>Skill {index + 1}</span>
          <input value={skill.name} maxLength={48} onChange={(event) => updateSkill(skill.key, 'name', event.target.value)} placeholder={title === 'Can teach' ? 'e.g. Acoustic guitar' : 'e.g. Contemporary dance'} aria-label={`${title} skill ${index + 1}`} aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldPrefix}-error` : undefined} />
        </label>
        <DropdownSelect fieldId={`${fieldPrefix}-${skill.key}-category`} label="Category" value={skill.category} options={skillCategories} onChange={(value) => updateSkill(skill.key, 'category', value)} />
        <DropdownSelect fieldId={`${fieldPrefix}-${skill.key}-level`} label="Level" value={skill.level} options={skillLevels} onChange={(value) => updateSkill(skill.key, 'level', value)} />
        <button className="profile-skill-editor-remove" type="button" disabled={skills.length === 1} aria-label={`Remove ${title.toLowerCase()} skill ${index + 1}`} onClick={() => onChange((current) => current.filter((item) => item.key !== skill.key))}>−</button>
      </div>)}
    </div>
    {error && <span className="profile-field-error" id={`${fieldPrefix}-error`} role="alert">{error}</span>}
    <button className="profile-skill-editor-add" type="button" disabled={skills.length >= 3} onClick={() => onChange((current) => [...current, createSkill()])}>＋ Add skill <span>{skills.length}/3</span></button>
  </fieldset>
}

export default function ProfileSkillsEditor({ canTeach, wantsToLearn, onSave, onCancel }) {
  const [teach, setTeach] = useState(() => createRows(canTeach))
  const [learn, setLearn] = useState(() => createRows(wantsToLearn))
  const [errors, setErrors] = useState({})

  const validateGroup = (skills, label) => {
    if (!skills.length) return `${label} at least one skill.`
    if (skills.some((skill) => skill.name.trim().length < 2)) return 'Enter at least 2 characters for each skill.'
    const names = skills.map((skill) => skill.name.trim().toLocaleLowerCase())
    if (new Set(names).size !== names.length) return 'Remove duplicate skills from this list.'
    return ''
  }

  const submit = (event) => {
    event.preventDefault()
    const nextErrors = {
      teach: validateGroup(teach, 'Add'),
      learn: validateGroup(learn, 'Add'),
    }
    setErrors(nextErrors)
    if (nextErrors.teach || nextErrors.learn) return
    const toProfileSkills = (skills) => skills.map(({ name, category, level }) => ({ name: name.trim().replace(/\s+/g, ' '), category, level }))
    onSave({ canTeach: toProfileSkills(teach), wantsToLearn: toProfileSkills(learn) })
  }

  return <form className="profile-skill-editor" onSubmit={submit} noValidate>
    <div className="profile-skill-editor-grid">
      <SkillGroup title="Can teach" description="Skills you feel ready to pass on." skills={teach} onChange={setTeach} fieldPrefix="edit-teach" error={errors.teach} />
      <SkillGroup title="Want to learn" description="Things you are curious to explore." skills={learn} onChange={setLearn} fieldPrefix="edit-learn" error={errors.learn} />
    </div>
    <div className="profile-skill-editor-actions"><span>Choose up to 3 skills in each list.</span><div><button className="subtle-action" type="button" onClick={onCancel}>Cancel</button><button className="button button-small" type="submit">Save skills <span>↗</span></button></div></div>
  </form>
}
