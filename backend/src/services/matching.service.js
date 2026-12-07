// Rule-based matching. The database does the scoring, so only one page of results is loaded.
import { Student } from '../models/Student.js'
import { User } from '../models/User.js'
import { cleanLine } from '../utils/text.js'
import { discoverableProfileFilter, toPagination, toPublicProfile } from './publicProfile.js'

export const SCORING = Object.freeze({
  // They can teach something you want to learn
  teachExact: 20,
  teachRelated: 12,
  // They want to learn something you can teach
  learnExact: 3,
  learnRelated: 2,
  mutualBonus: 10, // both of the above
  availabilityBonus: 2,
  maxSkillsCounted: 3, // per direction, so long skill lists cannot dominate
})

const MAX_QUERY_MS = 5000

// " acoustic guitar " contains " guitar " (a whole word), but " javascript " does not contain " java "
const toKey = (skillName) => ` ${cleanLine(skillName).toLowerCase()} `

// For each of my skill keys, finds the other student's skills that match it
function findHits(myKeys, theirField) {
  const theirSkills = {
    $map: {
      input: `$${theirField}`,
      as: 'skill',
      in: { name: '$$skill.skillName', key: { $concat: [' ', { $toLower: '$$skill.skillName' }, ' '] } },
    },
  }
  const related = {
    $or: [
      { $gte: [{ $indexOfCP: ['$$theirs.key', '$$mine'] }, 0] },
      { $gte: [{ $indexOfCP: ['$$mine', '$$theirs.key'] }, 0] },
    ],
  }

  return {
    $filter: {
      input: {
        $map: {
          // $literal stops text such as "$name" being read as a database field
          input: { $literal: myKeys },
          as: 'mine',
          in: {
            $let: {
              vars: { found: { $filter: { input: theirSkills, as: 'theirs', cond: related } } },
              in: { exact: { $in: ['$$mine', '$$found.key'] }, names: '$$found.name' },
            },
          },
        },
      },
      as: 'hit',
      cond: { $gt: [{ $size: '$$hit.names' }, 0] },
    },
  }
}

// Exact matches are counted first, then related ones, up to maxSkillsCounted
function points(hitsField, exactPoints, relatedPoints) {
  const exact = { $size: { $filter: { input: hitsField, as: 'hit', cond: '$$hit.exact' } } }
  return {
    $let: {
      vars: { exact: { $min: [exact, SCORING.maxSkillsCounted] }, all: { $min: [{ $size: hitsField }, SCORING.maxSkillsCounted] } },
      in: {
        $add: [
          { $multiply: ['$$exact', exactPoints] },
          { $multiply: [{ $subtract: ['$$all', '$$exact'] }, relatedPoints] },
        ],
      },
    },
  }
}

function sharedAvailability(mine) {
  const iAmFlexible = mine.includes('Flexible')
  return {
    $or: [
      iAmFlexible,
      { $in: ['Flexible', '$availability'] },
      { $gt: [{ $size: { $setIntersection: ['$availability', { $literal: mine }] } }, 0] },
    ],
  }
}

const unique = (hits) => [...new Set(hits.flatMap((hit) => hit.names))]

function explain({ teachHits, learnHits, sharesTime }) {
  const parts = []
  if (teachHits.length) parts.push(`Can teach what you want to learn: ${unique(teachHits).join(', ')}.`)
  if (learnHits.length) parts.push(`Wants to learn what you can teach: ${unique(learnHits).join(', ')}.`)
  if (teachHits.length && learnHits.length) parts.push('You can learn from each other.')
  if (sharesTime) parts.push('Your availability is compatible.')
  return parts.join(' ')
}

export async function recommendProfiles(currentUser, query) {
  const { page, limit } = query
  const wanted = currentUser.skillsToLearn.map((skill) => toKey(skill.skillName))
  const offered = currentUser.skillsToTeach.map((skill) => toKey(skill.skillName))
  const mySlots = [...currentUser.availability]
  const hasAny = (field) => ({ $gt: [{ $size: field }, 0] })

  const [facet] = await User.aggregate([
    { $match: discoverableProfileFilter(currentUser._id) },
    { $addFields: { teachHits: findHits(wanted, 'skillsToTeach'), learnHits: findHits(offered, 'skillsToLearn') } },
    // Keep only students with at least one complementary skill
    { $match: { $expr: { $or: [hasAny('$teachHits'), hasAny('$learnHits')] } } },
    { $addFields: { sharesTime: sharedAvailability(mySlots) } },
    {
      $addFields: {
        score: {
          $add: [
            points('$teachHits', SCORING.teachExact, SCORING.teachRelated),
            points('$learnHits', SCORING.learnExact, SCORING.learnRelated),
            { $cond: [{ $and: [hasAny('$teachHits'), hasAny('$learnHits')] }, SCORING.mutualBonus, 0] },
            { $cond: ['$sharesTime', SCORING.availabilityBonus, 0] },
          ],
        },
      },
    },
    // One document per user, so nobody can appear twice
    { $sort: { score: -1, name: 1, _id: 1 } },
    {
      $facet: {
        total: [{ $count: 'count' }],
        page: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          { $lookup: { from: Student.collection.name, localField: 'student', foreignField: '_id', as: 'record' } },
          {
            $project: {
              _id: 0, publicId: 1, name: 1, bio: 1, skillsToTeach: 1, skillsToLearn: 1, availability: 1,
              score: 1, teachHits: 1, learnHits: 1, sharesTime: 1,
              'record.branch': 1, 'record.admissionYear': 1,
            },
          },
        ],
      },
    },
  ]).option({ maxTimeMS: MAX_QUERY_MS })

  return {
    results: facet.page.map((match) => ({
      profile: toPublicProfile(match, match.record[0]),
      score: match.score,
      mutual: match.teachHits.length > 0 && match.learnHits.length > 0,
      explanation: explain(match),
    })),
    pagination: toPagination(query, facet.total[0]?.count ?? 0),
  }
}
