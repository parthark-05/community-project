// Pure rules. No database and no .env needed.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { validateCode, validateEmptyBody, validateFeedback, validateLocation } from '../../src/utils/attendanceValidation.js'
import { isCollegeEmail, normalizeEmail, parseCollegeEmail } from '../../src/utils/collegeEmail.js'
import { validateDiscoveryQuery, validatePagingQuery } from '../../src/utils/discoveryValidation.js'
import { distanceKm, isWithinCampus } from '../../src/utils/geo.js'
import { validateProfile } from '../../src/utils/profileValidation.js'
import { validateSessionRequest } from '../../src/utils/sessionValidation.js'
import { toCampusDateTime, toInstant, VERIFICATION_RULES } from '../../src/utils/sessionRules.js'
import { cleanLine, escapeRegex } from '../../src/utils/text.js'

const fields = (result) => result.errors.map((error) => error.field)

describe('college email format', () => {
  it('accepts and splits a valid address, ignoring capitals and spaces', () => {
    assert.deepEqual(parseCollegeEmail('  DemoAsha22CS@RNSIT.AC.IN '), { name: 'demoasha', year: '22', branch: 'cs' })
    assert.equal(normalizeEmail(' A@B.COM '), 'a@b.com')
  })

  it('rejects other formats and domains', () => {
    for (const email of ['asha@gmail.com', 'asha22cs@rnsit.ac.in.evil.com', 'asha@rnsit.ac.in', '22cs@rnsit.ac.in', 'asha22c@rnsit.ac.in', 'a22cs@x@rnsit.ac.in', '', null, undefined]) {
      assert.equal(isCollegeEmail(email), false, `accepted: ${email}`)
    }
  })
})

describe('profile validation', () => {
  const valid = {
    name: 'Test Person',
    bio: 'Hello',
    skillsToTeach: [{ skillName: 'Guitar', skillLevel: 'Advanced' }],
    skillsToLearn: [{ skillName: 'Pottery', skillLevel: 'Beginner' }],
    availability: ['Weekends'],
  }
  const check = (changes, requireComplete = true) => validateProfile({ ...valid, ...changes }, { requireComplete })

  it('accepts a complete profile', () => assert.deepEqual(check({}).errors, []))

  it('tidies text and matches availability regardless of capitals', () => {
    const { data } = check({ name: '  Test    Person\u0007 ', availability: ['  weekENDS '] })
    assert.equal(data.name, 'Test Person')
    assert.deepEqual(data.availability, ['Weekends'])
  })

  it('requires every required field when completing', () => {
    assert.deepEqual(fields(validateProfile({}, { requireComplete: true })).sort(), ['availability', 'name', 'skillsToLearn', 'skillsToTeach'])
  })

  it('refuses an empty update', () => assert.deepEqual(fields(validateProfile({}, { requireComplete: false })), ['body']))

  it('refuses fields the user may not set', () => {
    for (const key of ['collegeEmail', 'student', 'isEmailVerified', 'profileCompleted', 'publicId', '_id', '__proto__x']) {
      assert.ok(fields(check({ [key]: true })).includes('body'), key)
    }
  })

  it('refuses wrong types and out-of-range values', () => {
    const cases = {
      name: ['a', 'x'.repeat(61), 42, null],
      bio: ['x'.repeat(301), {}],
      skillsToTeach: [[], 'Guitar', [null], [{ skillName: 'G', skillLevel: 'Advanced' }], [{ skillName: 'Guitar', skillLevel: 'Expert' }], [{ skillName: 'Guitar', skillLevel: 'Advanced', extra: 1 }], Array.from({ length: 11 }, (_, i) => ({ skillName: `Skill ${i}`, skillLevel: 'Beginner' }))],
      availability: [[], ['Sometimes'], [7], 'Weekends', ['Weekends', 'weekends']],
    }
    for (const [field, values] of Object.entries(cases)) {
      values.forEach((value, i) => assert.ok(check({ [field]: value }).errors.length > 0, `${field} case ${i}`))
    }
  })

  it('refuses repeated skills', () => {
    const twice = [{ skillName: 'Guitar', skillLevel: 'Beginner' }, { skillName: ' guitar ', skillLevel: 'Advanced' }]
    assert.deepEqual(fields(check({ skillsToLearn: twice })), ['skillsToLearn'])
  })

  it('refuses a body that is not an object', () => {
    for (const body of [null, [], 'text', 5, undefined]) assert.deepEqual(fields(validateProfile(body, { requireComplete: true })), ['body'])
  })

  it('does not repeat submitted values in error messages', () => {
    const result = check({ name: 'z'.repeat(80), availability: ['<script>'] })
    assert.ok(!/zzzz|<script>/.test(JSON.stringify(result.errors)))
  })
})

describe('query validation', () => {
  it('uses default paging', () => assert.deepEqual(validatePagingQuery({}).values, { page: 1, limit: 10 }))

  it('accepts the limits and refuses values beyond them', () => {
    assert.deepEqual(validatePagingQuery({ page: '1000', limit: '50' }).errors, [])
    for (const query of [{ page: '0' }, { page: '1001' }, { limit: '51' }, { limit: '-1' }, { limit: '1.5' }, { limit: 'ten' }, { page: '9999999' }]) {
      assert.ok(validatePagingQuery(query).errors.length, JSON.stringify(query))
    }
  })

  it('refuses unknown or repeated parameters', () => {
    assert.ok(validatePagingQuery({ search: 'x' }).errors.length)
    assert.ok(validateDiscoveryQuery({ 'teaches[$ne]': 'x' }).errors.length)
    assert.ok(validateDiscoveryQuery({ search: ['a', 'b'] }).errors.length)
  })

  it('normalises choices and limits search length', () => {
    assert.equal(validateDiscoveryQuery({ level: 'advanced' }).values.level, 'Advanced')
    assert.equal(validateDiscoveryQuery({ level: '  ' }).values.level, undefined)
    assert.ok(validateDiscoveryQuery({ level: 'Expert' }).errors.length)
    assert.ok(validateDiscoveryQuery({ search: 'x'.repeat(51) }).errors.length)
  })

  it('escapes text used in patterns', () => {
    const text = 'c++ (a|b).*[x]'
    assert.ok(new RegExp(escapeRegex(text)).test(`learn ${text} now`))
    assert.equal(cleanLine('  a \n\t b  '), 'a b')
  })
})

describe('session request validation', () => {
  const now = Date.parse('2030-01-01T00:00:00Z')
  const valid = { recipientPublicId: 'x', date: '2030-01-02', startTime: '17:30', durationMinutes: 60, location: 'Library' }
  const check = (changes) => validateSessionRequest({ ...valid, ...changes }, now)

  it('reads date and time as India time', () => {
    const { data, errors } = check({})
    assert.deepEqual(errors, [])
    assert.equal(data.startsAt.toISOString(), '2030-01-02T12:00:00.000Z')
    assert.equal(data.endsAt.toISOString(), '2030-01-02T13:00:00.000Z')
    assert.deepEqual(toCampusDateTime(data.startsAt), { date: '2030-01-02', startTime: '17:30' })
  })

  it('refuses dates that do not exist', () => {
    assert.equal(toInstant('2030-02-30', '10:00'), null)
    assert.equal(toInstant('2030-01-02', '24:00'), null)
    assert.equal(toInstant('02-01-2030', '10:00'), null)
  })

  it('refuses invalid fields', () => {
    const cases = [
      { date: '2029-12-01' }, { date: '2031-01-01' }, { date: 5 }, { startTime: '5pm' },
      { durationMinutes: 14 }, { durationMinutes: 241 }, { durationMinutes: 30.5 }, { durationMinutes: '60' },
      { location: 'a' }, { location: 'x'.repeat(81) }, { location: undefined },
      { message: 'x'.repeat(301) }, { message: 7 }, { recipientPublicId: { $ne: 1 } },
      { requester: 'someone' }, { status: 'ACCEPTED' },
    ]
    cases.forEach((changes, i) => assert.ok(check(changes).errors.length, `case ${i}`))
    assert.ok(validateSessionRequest(null, now).errors.length)
  })
})

describe('check-in, code and feedback validation', () => {
  it('accepts coordinates at the extremes', () => {
    assert.deepEqual(validateLocation({ latitude: -90, longitude: 180 }).errors, [])
  })

  it('refuses invalid coordinates and extra fields', () => {
    const cases = [null, [], {}, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: -181 }, { latitude: '1', longitude: 1 }, { latitude: NaN, longitude: 1 }, { latitude: Infinity, longitude: 1 }, { latitude: 1 }, { latitude: 1, longitude: 1, userId: 'x' }]
    cases.forEach((body, i) => assert.ok(validateLocation(body).errors.length, `case ${i}`))
  })

  it('ignores capitals, spaces and hyphens in a session code', () => {
    const { data, errors } = validateCode({ sessionCode: 'abcd-23 45' })
    assert.deepEqual(errors, [])
    assert.ok(data.sessionCode === undefined && data.code === 'ABCD2345', 'code was not normalised')
  })

  it('refuses malformed session codes', () => {
    for (const body of [{}, { sessionCode: 12345678 }, { sessionCode: 'ABC' }, { sessionCode: 'OOOOOOOO' }, { sessionCode: 'ABCD2345', extra: 1 }, null]) {
      assert.ok(validateCode(body).errors.length)
    }
  })

  it('allows only an empty body for actions without input', () => {
    assert.deepEqual(validateEmptyBody(undefined), [])
    assert.deepEqual(validateEmptyBody({}), [])
    for (const body of [{ credits: 100 }, [], 'x', null]) assert.equal(validateEmptyBody(body).length, 1)
  })

  it('validates rating and comment', () => {
    assert.deepEqual(validateFeedback({ rating: 1, comment: '  ok ' }).data, { rating: 1, comment: 'ok' })
    assert.deepEqual(validateFeedback({ rating: 5, comment: 'x'.repeat(500) }).errors, [])
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 2.5 }, { rating: '5' }, { rating: 5, comment: 'x'.repeat(501) }, { rating: 5, comment: null }, { rating: 5, recipient: 'x' }, null]) {
      assert.ok(validateFeedback(body).errors.length)
    }
  })
})

describe('distance', () => {
  const origin = { latitude: 0, longitude: 0 }

  it('is zero for the same point and symmetric', () => {
    const a = { latitude: 12.9, longitude: 77.5 }
    const b = { latitude: 13.1, longitude: 77.7 }
    assert.equal(distanceKm(a, a), 0)
    assert.ok(Math.abs(distanceKm(a, b) - distanceKm(b, a)) < 1e-9)
  })

  it('matches known distances', () => {
    assert.ok(Math.abs(distanceKm(origin, { latitude: 1, longitude: 0 }) - 111.195) < 0.01)
    assert.ok(Math.abs(distanceKm({ latitude: 12.9716, longitude: 77.5946 }, { latitude: 12.2958, longitude: 76.6394 }) - 128) < 3)
  })

  it('stays finite at opposite sides of the world and across the date line', () => {
    assert.ok(Number.isFinite(distanceKm(origin, { latitude: 0, longitude: 180 })))
    assert.ok(distanceKm({ latitude: 0, longitude: 179.99 }, { latitude: 0, longitude: -179.99 }) < 3)
  })
})

describe('campus radius', () => {
  const centre = { latitude: 12.90111, longitude: 77.51806 }
  const metresPerDegree = (6371008.8 * Math.PI) / 180
  const north = (metres) => ({ latitude: centre.latitude + metres / metresPerDegree, longitude: centre.longitude })
  const east = (metres) => ({ latitude: centre.latitude, longitude: centre.longitude + metres / (metresPerDegree * Math.cos((centre.latitude * Math.PI) / 180)) })

  it('uses the fixed RNSIT centre and a 5,000 metre radius', () => {
    assert.deepEqual({ ...VERIFICATION_RULES.campus }, { ...centre, radiusMetres: 5000 })
    assert.ok(Object.isFrozen(VERIFICATION_RULES.campus))
  })

  it('accepts positions up to 5,000 metres in every direction and refuses beyond', () => {
    assert.ok(isWithinCampus(centre))
    for (const direction of [north, east]) {
      for (const sign of [1, -1]) {
        assert.ok(isWithinCampus(direction(sign * 4999)), 'inside')
        assert.ok(!isWithinCampus(direction(sign * 5001)), 'outside')
      }
    }
  })

  it('refuses far away places and swapped coordinates', () => {
    for (const point of [{ latitude: 12.9716, longitude: 77.5946 }, { latitude: 0, longitude: 0 }, { latitude: -12.90111, longitude: 77.51806 }, { latitude: 77.51806, longitude: 12.90111 }]) {
      assert.ok(!isWithinCampus(point))
    }
  })
})
