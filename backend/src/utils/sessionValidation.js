import { SESSION_LIMITS, toInstant } from './sessionRules.js'
import { clean, cleanLine } from './text.js'

// The only fields a caller may send. The requester always comes from the sign-in session,
// and status and timestamps are set by the server.
const FIELDS = ['recipientPublicId', 'date', 'startTime', 'durationMinutes', 'location', 'message']

export function validateSessionRequest(body, now = Date.now()) {
  const errors = []
  const fail = (field, message) => errors.push({ field, message })

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { errors: [{ field: 'body', message: 'Send a JSON object' }] }
  }
  if (Object.keys(body).some((key) => !FIELDS.includes(key))) {
    fail('body', `Only these fields are allowed: ${FIELDS.join(', ')}`)
  }

  const text = (field, { min = 0, max }, tidy, required = true) => {
    const value = body[field]
    if (value === undefined && !required) return ''
    if (typeof value !== 'string') return fail(field, required ? 'This field is required, as text' : 'Must be text')
    const result = tidy(value)
    if (result.length < min || result.length > max) {
      return fail(field, min ? `Must be ${min} to ${max} characters` : `Must be at most ${max} characters`)
    }
    return result
  }

  if (typeof body.recipientPublicId !== 'string') fail('recipientPublicId', 'This field is required, as text')

  const location = text('location', SESSION_LIMITS.location, cleanLine)
  const message = text('message', SESSION_LIMITS.message, clean, false)

  const { min, max } = SESSION_LIMITS.durationMinutes
  const duration = body.durationMinutes
  if (!Number.isInteger(duration) || duration < min || duration > max) {
    fail('durationMinutes', `Must be a whole number from ${min} to ${max}`)
  }

  let startsAt = null
  if (typeof body.date !== 'string') fail('date', 'Use the format YYYY-MM-DD')
  if (typeof body.startTime !== 'string') fail('startTime', 'Use the 24-hour format HH:MM')
  if (typeof body.date === 'string' && typeof body.startTime === 'string') {
    startsAt = toInstant(body.date, body.startTime)
    if (!startsAt) fail('date', 'Use a real date as YYYY-MM-DD and a time as HH:MM')
    else if (startsAt.getTime() <= now) fail('date', 'The session must start in the future')
    else if (startsAt.getTime() > now + SESSION_LIMITS.maxDaysAhead * 86400000) {
      fail('date', `The session must be within ${SESSION_LIMITS.maxDaysAhead} days`)
    }
  }

  if (errors.length) return { errors }

  return {
    errors,
    data: {
      recipientPublicId: body.recipientPublicId,
      startsAt,
      durationMinutes: duration,
      endsAt: new Date(startsAt.getTime() + duration * 60000),
      location,
      message,
    },
  }
}
