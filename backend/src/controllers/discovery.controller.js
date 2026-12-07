import { discoverProfiles } from '../services/discovery.service.js'
import { recommendProfiles } from '../services/matching.service.js'
import { isProfileComplete } from '../services/publicProfile.js'
import { validateDiscoveryQuery, validatePagingQuery } from '../utils/discoveryValidation.js'

function sendInvalid(res, errors) {
  res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Check the query parameters.', errors })
}

export async function getDiscovery(req, res) {
  const { values, errors } = validateDiscoveryQuery(req.query)
  if (errors.length) return sendInvalid(res, errors)

  res.json(await discoverProfiles(req.user._id, values))
}

export async function getRecommendations(req, res) {
  const { values, errors } = validatePagingQuery(req.query)
  if (errors.length) return sendInvalid(res, errors)

  // Matching needs the caller's own skills
  if (!isProfileComplete(req.user)) {
    return res.status(409).json({ code: 'PROFILE_NOT_COMPLETED', message: 'Complete your profile to get recommendations.' })
  }

  res.json(await recommendProfiles(req.user, values))
}
