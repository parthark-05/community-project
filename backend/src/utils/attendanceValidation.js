import { CREDIT_RULES, FEEDBACK_RULES } from './rewardRules.js'
import { clean } from './text.js'

// Strict input checks. Error messages never repeat what the caller sent.

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

function checkShape(body, allowed) {
  if (!isPlainObject(body)) return [{ field: 'body', message: 'Send a JSON object' }]
  if (Object.keys(body).some((key) => !allowed.includes(key))) {
    return [{ field: 'body', message: `Only these fields are allowed: ${allowed.join(', ')}` }]
  }
  return []
}

// For endpoints that take no input at all
export function validateEmptyBody(body) {
  const empty = body === undefined || (isPlainObject(body) && Object.keys(body).length === 0)
  return empty ? [] : [{ field: 'body', message: 'Send no fields' }]
}

export function validateLocation(body) {
  const errors = checkShape(body, ['latitude', 'longitude'])
  if (!isPlainObject(body)) return { errors }

  for (const [field, max] of [['latitude', 90], ['longitude', 180]]) {
    const value = body[field]
    if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > max) {
      errors.push({ field, message: `Must be a number from -${max} to ${max}` })
    }
  }
  return { errors, data: { latitude: body.latitude, longitude: body.longitude } }
}

export function validateFeedback(body) {
  const errors = checkShape(body, ['rating', 'comment', 'creditsToGive'])
  if (!isPlainObject(body)) return { errors }

  const { min, max } = FEEDBACK_RULES.rating
  if (!Number.isInteger(body.rating) || body.rating < min || body.rating > max) {
    errors.push({ field: 'rating', message: `Must be a whole number from ${min} to ${max}` })
  }

  const creditsToGive = body.creditsToGive === undefined ? 0 : body.creditsToGive
  if (!Number.isInteger(creditsToGive) || creditsToGive < 0 || creditsToGive > CREDIT_RULES.maxPerSession) {
    errors.push({ field: 'creditsToGive', message: `Must be a whole number from 0 to ${CREDIT_RULES.maxPerSession}` })
  }

  let comment = ''
  if (body.comment !== undefined) {
    if (typeof body.comment !== 'string') errors.push({ field: 'comment', message: 'Must be text' })
    else comment = clean(body.comment)
    if (comment.length > FEEDBACK_RULES.commentMax) {
      errors.push({ field: 'comment', message: `Must be at most ${FEEDBACK_RULES.commentMax} characters` })
    }
  }
  return { errors, data: { rating: body.rating, comment, creditsToGive } }
}
