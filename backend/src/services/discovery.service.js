import { User } from '../models/User.js'
import { escapeRegex } from '../utils/text.js'
import { discoverableProfileFilter, toPagination, toPublicProfile } from './publicProfile.js'

const MAX_QUERY_MS = 5000

// Case-insensitive "contains". The text is escaped, so it is never treated as a pattern.
const contains = (text) => ({ $regex: escapeRegex(text), $options: 'i' })

export function buildDiscoveryFilter(currentUserId, { search, teaches, learns, level, availability }) {
  const conditions = []

  if (search) {
    conditions.push({
      $or: [
        { name: contains(search) },
        { 'skillsToTeach.skillName': contains(search) },
        { 'skillsToLearn.skillName': contains(search) },
      ],
    })
  }

  // The level belongs to the teaching skill, unless only "learns" was given
  const levelOnLearning = Boolean(level && learns && !teaches)

  // $elemMatch makes the skill name and level apply to the SAME skill
  if (teaches || (level && !levelOnLearning)) {
    const skill = {}
    if (teaches) skill.skillName = contains(teaches)
    if (level && !levelOnLearning) skill.skillLevel = level
    conditions.push({ skillsToTeach: { $elemMatch: skill } })
  }

  if (learns) {
    const skill = { skillName: contains(learns) }
    if (levelOnLearning) skill.skillLevel = level
    conditions.push({ skillsToLearn: { $elemMatch: skill } })
  }

  // Kept separate from the completeness check on the same field
  if (availability) conditions.push({ availability })

  const filter = discoverableProfileFilter(currentUserId)
  return conditions.length ? { ...filter, $and: conditions } : filter
}

export async function discoverProfiles(currentUserId, query) {
  const filter = buildDiscoveryFilter(currentUserId, query)
  const { page, limit } = query

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-_id publicId student name bio skillsToTeach skillsToLearn availability')
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('student', '-_id branch admissionYear')
      .maxTimeMS(MAX_QUERY_MS)
      .lean(),
    User.countDocuments(filter).maxTimeMS(MAX_QUERY_MS),
  ])

  return {
    results: users.map((user) => toPublicProfile(user, user.student)),
    pagination: toPagination(query, total),
  }
}
