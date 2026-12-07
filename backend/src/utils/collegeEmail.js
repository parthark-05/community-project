// The rules for college email addresses live here, so they can be changed in one place.
// Format: [name][year][branch]@rnsit.ac.in, for example demoasha25cs@rnsit.ac.in

export const COLLEGE_EMAIL_DOMAIN = 'rnsit.ac.in'

const LOCAL_PART_PATTERN = /^([a-z]+)(\d{2})([a-z]{2,5})$/

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase()
}

// Returns the parts of a valid college email, or null if it does not match the format
export function parseCollegeEmail(email) {
  const [localPart, domain, ...extra] = normalizeEmail(email).split('@')
  if (domain !== COLLEGE_EMAIL_DOMAIN || extra.length > 0) return null

  const match = LOCAL_PART_PATTERN.exec(localPart)
  if (!match) return null

  const [, name, year, branch] = match
  return { name, year, branch }
}

export function isCollegeEmail(email) {
  return parseCollegeEmail(email) !== null
}
