import { FEEDBACK_RULES } from './rewardRules.js'
import { VERIFICATION_RULES } from './sessionRules.js'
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

export function validateCode(body) {
  const errors = checkShape(body, ['sessionCode'])
  if (!isPlainObject(body)) return { errors }

  // Capitals, spaces and hyphens do not matter when typing a code
  const code = typeof body.sessionCode === 'string' ? body.sessionCode.replace(/[\s-]/g, '').toUpperCase() : ''
  const { alphabet, length } = VERIFICATION_RULES.code
  if (code.length !== length || [...code].some((char) => !alphabet.includes(char))) {
    errors.push({ field: 'sessionCode', message: `Enter the ${length}-character session code` })
  }
  return { errors, data: { code } }
}

export function validateFeedback(body) {
  const errors = checkShape(body, ['rating', 'comment'])
  if (!isPlainObject(body)) return { errors }

  const { min, max } = FEEDBACK_RULES.rating
  if (!Number.isInteger(body.rating) || body.rating < min || body.rating > max) {
    errors.push({ field: 'rating', message: `Must be a whole number from ${min} to ${max}` })
  }

  let comment = ''
  if (body.comment !== undefined) {
    if (typeof body.comment !== 'string') errors.push({ field: 'comment', message: 'Must be text' })
    else comment = clean(body.comment)
    if (comment.length > FEEDBACK_RULES.commentMax) {
      errors.push({ field: 'comment', message: `Must be at most ${FEEDBACK_RULES.commentMax} characters` })
    }
  }
  return { errors, data: { rating: body.rating, comment } }
}
