// Rules for learning-session requests

export const SESSION_STATUS = Object.freeze({
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
})

// Location checks are enforced by the server. Coordinates are checked and discarded.
export const VERIFICATION_RULES = Object.freeze({
  checkOutGraceMs: 120 * 60 * 1000, // how long after the scheduled end confirmations stay open
  // Fixed by the project: each participant must be this close to the campus centre of
  // RNS Institute of Technology, Bengaluru. Not configurable by callers or the environment.
  campus: Object.freeze({ latitude: 12.90111, longitude: 77.51806, radiusMetres: 5000 }),
})

export const SESSION_LIMITS = Object.freeze({
  durationMinutes: { min: 15, max: 240 },
  location: { min: 2, max: 80 }, // 80 matches the frontend's input
  message: { max: 300 },
  maxDaysAhead: 90,
})

// Dates and times are entered in campus local time (India Standard Time, no daylight saving)
export const CAMPUS_UTC_OFFSET = '+05:30'
const OFFSET_MS = 330 * 60 * 1000

// Returns the moment a campus date and time refer to, or null if they are not real
export function toInstant(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null

  const instant = new Date(`${date}T${time}:00${CAMPUS_UTC_OFFSET}`)
  if (Number.isNaN(instant.getTime())) return null
  // Dates such as 30 February would silently roll over, so compare after converting back
  return toCampusDateTime(instant).date === date ? instant : null
}

export function toCampusDateTime(instant) {
  const shifted = new Date(instant.getTime() + OFFSET_MS).toISOString()
  return { date: shifted.slice(0, 10), startTime: shifted.slice(11, 16) }
}
