import { User } from '../models/User.js'
import { REQUIRED_LISTS } from '../utils/profileRules.js'

const PUBLIC_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// A MongoDB filter for profiles that may be shown to other students
export function discoverableProfileFilter(excludeUserId) {
  return {
    _id: { $ne: excludeUserId },
    isEmailVerified: true, // unverified accounts are never shown
    profileCompleted: true,
    publicId: { $type: 'string' },
    name: { $type: 'string', $ne: '' },
    // "list.0 exists" means the list has at least one entry
    ...Object.fromEntries(REQUIRED_LISTS.map((field) => [`${field}.0`, { $exists: true }])),
  }
}

// Turns a public ID back into a user, for features that target another student (such as
// session requests later). Applies the same visibility rules as discovery.
export async function findDiscoverableUser(publicId, currentUserId) {
  if (typeof publicId !== 'string' || !PUBLIC_ID_PATTERN.test(publicId)) return null
  return User.findOne({ ...discoverableProfileFilter(currentUserId), publicId })
}

export function isProfileComplete(user) {
  return Boolean(user.profileCompleted && user.name && REQUIRED_LISTS.every((field) => user[field]?.length))
}

const toSkill = ({ skillName, skillLevel }) => ({ skillName, skillLevel })

// The ONLY details of another student that are ever sent out. Fields are listed one by
// one so that anything added to User later stays private by default.
export function toPublicProfile(user, student) {
  return {
    publicId: user.publicId,
    name: user.name,
    branch: student?.branch ?? null,
    admissionYear: student?.admissionYear ?? null,
    bio: user.bio ?? '',
    skillsToTeach: user.skillsToTeach.map(toSkill),
    skillsToLearn: user.skillsToLearn.map(toSkill),
    availability: [...user.availability],
  }
}

export function toPagination({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) }
}
