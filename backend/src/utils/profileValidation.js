import { AVAILABILITY_OPTIONS, LIMITS, REQUIRED_LISTS, SKILL_LEVELS } from './profileRules.js'
import { clean, cleanLine, matchOption } from './text.js'

// Checks profile input strictly: wrong types are rejected rather than converted.
// Error messages never repeat what the caller sent.

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

function readText(value, field, { min = 0, max }, errors, tidy = cleanLine) {
  if (typeof value !== 'string') {
    errors.push({ field, message: 'Must be text' })
    return undefined
  }
  const text = tidy(value)
  if (text.length < min || text.length > max) {
    const message = min ? `Must be ${min} to ${max} characters` : `Must be at most ${max} characters`
    errors.push({ field, message })
    return undefined
  }
  return text
}

// A required list: at least one entry, at most maxItems
function readList(value, field, maxItems, errors) {
  if (!Array.isArray(value)) {
    errors.push({ field, message: 'Must be a list' })
    return []
  }
  if (value.length === 0) {
    errors.push({ field, message: 'Add at least one entry' })
    return []
  }
  if (value.length > maxItems) {
    errors.push({ field, message: `No more than ${maxItems} entries are allowed` })
    return []
  }
  return value
}

function rejectDuplicates(values, field, errors) {
  const keys = values.filter(Boolean).map((value) => value.toLowerCase())
  if (new Set(keys).size !== keys.length) errors.push({ field, message: 'Entries must not repeat' })
}

function readSkills(value, field, errors) {
  const skills = readList(value, field, LIMITS.skills, errors).map((item, index) => {
    const path = `${field}[${index}]`
    if (!isPlainObject(item) || Object.keys(item).some((key) => key !== 'skillName' && key !== 'skillLevel')) {
      errors.push({ field: path, message: 'Must contain only skillName and skillLevel' })
      return {}
    }
    const skillName = readText(item.skillName, `${path}.skillName`, LIMITS.skillName, errors)
    if (!SKILL_LEVELS.includes(item.skillLevel)) {
      errors.push({ field: `${path}.skillLevel`, message: `Must be one of: ${SKILL_LEVELS.join(', ')}` })
    }
    return { skillName, skillLevel: item.skillLevel }
  })
  rejectDuplicates(skills.map((skill) => skill.skillName), field, errors)
  return skills
}

function readAvailability(value, errors) {
  const entries = readList(value, 'availability', AVAILABILITY_OPTIONS.length, errors).map((item, index) => {
    const option = typeof item === 'string' ? matchOption(AVAILABILITY_OPTIONS, item) : undefined
    if (!option) {
      errors.push({ field: `availability[${index}]`, message: `Must be one of: ${AVAILABILITY_OPTIONS.join(', ')}` })
    }
    return option
  })
  rejectDuplicates(entries, 'availability', errors)
  return entries
}

// The only fields a caller may set. Anything else (email, student, verification
// status, profileCompleted and so on) is rejected.
const readers = {
  name: (value, errors) => readText(value, 'name', LIMITS.name, errors),
  bio: (value, errors) => readText(value, 'bio', LIMITS.bio, errors, clean),
  skillsToTeach: (value, errors) => readSkills(value, 'skillsToTeach', errors),
  skillsToLearn: (value, errors) => readSkills(value, 'skillsToLearn', errors),
  availability: readAvailability,
}

// requireComplete: used when completing a profile, where every required field must be sent.
// Otherwise only the fields that were sent are checked.
export function validateProfile(body, { requireComplete }) {
  const errors = []
  const data = {}

  if (!isPlainObject(body)) {
    return { data, errors: [{ field: 'body', message: 'Send a JSON object' }] }
  }

  const keys = Object.keys(body)
  if (keys.some((key) => !Object.hasOwn(readers, key))) {
    errors.push({ field: 'body', message: `Only these fields are allowed: ${Object.keys(readers).join(', ')}` })
  }

  for (const [field, read] of Object.entries(readers)) {
    if (Object.hasOwn(body, field)) data[field] = read(body[field], errors)
  }

  if (requireComplete) {
    for (const field of ['name', ...REQUIRED_LISTS]) {
      if (!Object.hasOwn(body, field)) errors.push({ field, message: 'This field is required' })
    }
  } else if (keys.length === 0) {
    errors.push({ field: 'body', message: 'Send at least one field to update' })
  }

  return { data, errors }
}
