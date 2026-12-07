// Session codes, check-in and check-out. Time passing is simulated by moving timestamps.
import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { VERIFICATION_RULES } from '../../src/utils/sessionRules.js'
import { alter, assertNotLogged, assertResponsesPrivate, call, CAMPUS, countByStatus, createSession, expectStatus, kmNorth, logs, MINUTE, people, person, reload, requestBody, resetLimits, sessionUrl, useTestApp, verifySessionCode } from '../helpers/harness.js'

useTestApp()

const secrets = []
const post = (who, request, action, body) => call(who, 'POST', sessionUrl(request, action), body === undefined ? {} : { body })
const view = async (who, request) => expectStatus(await call(who, 'GET', sessionUrl(request, 'verification')), 200).body.verification
const confirmedBy = async (request, phase = 'checkInBy') => ((await reload(request)).attendance[phase] ?? []).map(String)
const south = (km) => kmNorth(-km)

// True if a stored value holds a position: a coordinate field, or a number or text close
// to the campus coordinates. Dates and IDs are skipped, so timestamps cannot match.
function holdsPosition(value, key = '') {
  if (/^(latitude|longitude|coordinates|lat|lng)$/i.test(key)) return true
  if (typeof value === 'number') return (value > 12.8 && value < 13) || (value > 77.4 && value < 77.6)
  // [.] is a real full stop, so hexadecimal hashes cannot match
  if (typeof value === 'string') return /(^|[^0-9:])(12[.][89]|77[.][45])[0-9]{2}/.test(value) && Number.isNaN(Date.parse(value))
  if (Array.isArray(value)) return value.some((item) => holdsPosition(item))
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.entries(value).some(([name, item]) => holdsPosition(item, name))
  }
  return false
}

// Searches every collection of the temporary database
async function assertNoPositionStored() {
  for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
    const documents = await mongoose.connection.db.collection(name).find({}).toArray()
    assert.ok(!documents.some((document) => holdsPosition(document)), `position stored in ${name}`)
  }
}

async function meeting(options) {
  const [a, b] = await people(2)
  return { a, b, request: await createSession(a, b, options) }
}
const verified = (extra = {}) => meeting({ attendance: { codeVerifiedAt: new Date(), ...extra } })
const checkedIn = (minutesAgo = 45, options = {}) => {
  const time = new Date(Date.now() - minutesAgo * MINUTE)
  return meeting({ ...options, attendance: { codeVerifiedAt: time, checkInStartedAt: time, checkedInAt: time } })
}
async function newCode(who, request) {
  const r = expectStatus(await post(who, request, 'code'), 201)
  secrets.push(r.body.sessionCode)
  return r
}
const enter = (who, request, sessionCode) => post(who, request, 'code/verify', { sessionCode })
const otherCode = (code) => (code === 'AAAAAAAA' ? 'BBBBBBBB' : 'AAAAAAAA')
const allowNewCode = (request) => alter(request, { 'attendance.codeIssuedAt': new Date(Date.now() - MINUTE) })

const actions = [['GET', 'verification'], ['POST', 'code'], ['POST', 'code/verify', { sessionCode: 'ABCDEFGH' }], ['POST', 'check-in', CAMPUS], ['POST', 'check-out', CAMPUS], ['POST', 'complete'], ['POST', 'feedback', { rating: 5 }], ['GET', 'feedback']]

describe('who may use verification', () => {
  it('refuses signed-out callers, outsiders and incomplete profiles', async () => {
    const { request } = await meeting()
    const outsider = await person()
    const incomplete = await person({ complete: false })
    for (const [method, action, body] of actions) {
      const attempt = (who) => call(who, method, sessionUrl(request, action), body ? { body } : {})
      expectStatus(await attempt(null), 401)
      expectStatus(await attempt(outsider), 404, 'REQUEST_NOT_FOUND')
      expectStatus(await attempt(incomplete), 403, 'PROFILE_NOT_COMPLETED')
    }
  })

  it('does not accept database IDs or invented IDs', async () => {
    const { a, request } = await meeting()
    for (const publicId of [String(request._id), 'abc', '00000000-0000-4000-8000-000000000000']) {
      expectStatus(await post(a, { publicId }, 'code'), 404)
    }
  })

  for (const status of ['PENDING', 'DECLINED', 'CANCELLED']) {
    it(`refuses a ${status.toLowerCase()} request at every step`, async () => {
      const { a, b, request } = await meeting({ status })
      await alter(request, { 'attendance.codeHash': 'a'.repeat(64), 'attendance.codeIssuedBy': a._id, 'attendance.codeExpiresAt': new Date(Date.now() + MINUTE), 'attendance.codeAttempts': 0 })
      expectStatus(await post(a, request, 'code'), 409, 'INVALID_STATUS')
      expectStatus(await enter(b, request, 'ABCDEFGH'), 409, 'INVALID_STATUS')
      expectStatus(await post(a, request, 'check-in', CAMPUS), 409, 'INVALID_STATUS')
      expectStatus(await post(a, request, 'check-out', CAMPUS), 409, 'INVALID_STATUS')
      expectStatus(await post(a, request, 'complete'), 409, 'INVALID_STATUS')
    })
  }
})

describe('session codes', () => {
  it('opens 15 minutes before the start and closes at the end', async () => {
    const early = await meeting({ startsInMinutes: 30 })
    expectStatus(await post(early.a, early.request, 'code'), 409, 'TOO_EARLY')
    const open = await meeting({ startsInMinutes: 14 })
    await newCode(open.a, open.request)
    const over = await meeting({ startsInMinutes: -90 })
    expectStatus(await post(over.a, over.request, 'code'), 409, 'WINDOW_CLOSED')
  })

  it('shows an unpredictable code once and stores only its hash', async () => {
    const { a, b, request } = await meeting()
    const r = await newCode(a, request)
    const code = r.body.sessionCode
    assert.ok([...code].every((c) => VERIFICATION_RULES.code.alphabet.includes(c)) && code.length === 8, 'unexpected code format')
    assert.equal(r.headers.get('cache-control'), 'no-store')
    const stored = await reload(request)
    assert.match(stored.attendance.codeHash, /^[0-9a-f]{64}$/)
    assert.ok(!JSON.stringify(stored).includes(code), 'plain code stored')
    const seen = JSON.stringify([await view(a, request), await view(b, request)])
    assert.ok(!seen.includes(code), 'code visible in verification view')
    assert.equal((await view(a, request)).code, 'YOU_ARE_SHOWING')
    assert.equal((await view(b, request)).code, 'READY_FOR_YOU_TO_ENTER')
    const other = await meeting()
    assert.ok((await newCode(other.a, other.request)).body.sessionCode !== code)
  })

  it('must be entered by the other participant, exactly once', async () => {
    const { a, b, request } = await meeting()
    const code = (await newCode(b, request)).body.sessionCode
    expectStatus(await enter(b, request, code), 403, 'CANNOT_VERIFY_OWN_CODE')
    const typed = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`
    const results = await Promise.all([1, 2, 3].map(() => enter(a, request, typed)))
    assert.equal(results.filter((r) => r.status === 200).length, 1)
    assert.ok(results.every((r) => [200, 400, 409].includes(r.status)), JSON.stringify(countByStatus(results)))
    expectStatus(await enter(a, request, code), 409, 'CODE_ALREADY_VERIFIED')
    expectStatus(await post(a, request, 'code'), 409, 'CODE_ALREADY_VERIFIED')
    assert.equal((await reload(request)).attendance.codeHash, undefined)
  })

  it('refuses wrong, malformed and expired codes', async () => {
    const { a, b, request } = await meeting()
    expectStatus(await enter(b, request, 'ABCDEFGH'), 400, 'INVALID_OR_EXPIRED_CODE')
    const code = (await newCode(a, request)).body.sessionCode
    expectStatus(await enter(b, request, otherCode(code)), 400, 'INVALID_OR_EXPIRED_CODE')
    expectStatus(await enter(b, request, 'abc'), 400, 'VALIDATION_ERROR')
    expectStatus(await post(b, request, 'code/verify', { sessionCode: code, userId: a.id }), 400, 'VALIDATION_ERROR')
    expectStatus(await post(a, request, 'code', { sessionCode: code }), 400, 'VALIDATION_ERROR')
    await alter(request, { 'attendance.codeExpiresAt': new Date(Date.now() - 1000) })
    expectStatus(await enter(b, request, code), 400, 'INVALID_OR_EXPIRED_CODE')
  })

  it('allows 5 guesses per code, even sent at once; a new code replaces the old', async () => {
    const { a, b, request } = await meeting()
    const code = (await newCode(a, request)).body.sessionCode
    const guesses = await Promise.all(Array.from({ length: 15 }, () => enter(b, request, otherCode(code))))
    assert.ok(guesses.every((r) => r.status === 400))
    assert.equal((await reload(request)).attendance.codeAttempts, VERIFICATION_RULES.code.maxAttempts)
    expectStatus(await enter(b, request, code), 400, 'INVALID_OR_EXPIRED_CODE')
    await allowNewCode(request)
    const next = (await newCode(a, request)).body.sessionCode
    expectStatus(await enter(b, request, code), 400)
    expectStatus(await enter(b, request, next), 200)
  })

  it('limits how often and how many codes can be made', async () => {
    const { a, request } = await meeting()
    await newCode(a, request)
    expectStatus(await post(a, request, 'code'), 429, 'CODE_COOLDOWN')
    await allowNewCode(request)
    await alter(request, { 'attendance.codesIssued': VERIFICATION_RULES.code.maxPerSession })
    expectStatus(await post(a, request, 'code'), 429, 'CODE_LIMIT_REACHED')
  })

  it('creates one code when requested at once', async () => {
    const { a, b, request } = await meeting()
    const results = await Promise.all([post(a, request, 'code'), post(b, request, 'code'), post(a, request, 'code')])
    assert.deepEqual(countByStatus(results), { 201: 1, 429: 2 })
  })

  it('limits each user to 30 code actions', async () => {
    const { a, request } = await meeting()
    await resetLimits()
    for (let i = 0; i < 30; i++) assert.notEqual((await post(a, request, 'code/verify', {})).status, 429)
    expectStatus(await post(a, request, 'code'), 429, 'TOO_MANY_REQUESTS')
  })
})

describe('check-in', () => {
  it('needs a verified code first', async () => {
    const { a, request } = await meeting()
    expectStatus(await post(a, request, 'check-in', CAMPUS), 409, 'CODE_NOT_VERIFIED')
  })

  it('refuses invalid coordinates and extra identity fields', async () => {
    const { a, b, request } = await verified()
    for (const body of [{}, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: 181 }, { latitude: '12', longitude: 77 }, { latitude: null, longitude: 77 }, { ...CAMPUS, userId: b.id }, '{"latitude":1e999,"longitude":0}']) {
      expectStatus(await post(a, request, 'check-in', body), 400, 'VALIDATION_ERROR')
    }
    assert.deepEqual(await confirmedBy(request), [])
  })

  it('needs both participants, each submitting once', async () => {
    const { a, b, request } = await verified()
    const first = expectStatus(await post(a, request, 'check-in', CAMPUS), 200)
    assert.equal(first.body.state, 'WAITING_FOR_PARTNER')
    assert.deepEqual(await confirmedBy(request), [String(a._id)])
    expectStatus(await post(a, request, 'check-in', CAMPUS), 409, 'ALREADY_SUBMITTED')
    assert.equal((await view(a, request)).checkIn, 'WAITING_FOR_PARTNER')
    assert.equal((await view(b, request)).checkIn, 'PARTNER_WAITING_FOR_YOU')
    assert.equal(expectStatus(await post(b, request, 'check-in', kmNorth(1)), 200).body.state, 'VERIFIED')
    expectStatus(await post(a, request, 'check-in', CAMPUS), 409, 'ALREADY_CHECKED_IN')
  })

  it('accepts two people almost 10 km apart who are both within the campus radius', async () => {
    const { a, b, request } = await verified()
    expectStatus(await post(a, request, 'check-in', kmNorth(4.9)), 200)
    assert.equal(expectStatus(await post(b, request, 'check-in', south(4.9)), 200).body.state, 'VERIFIED')
  })

  it('refuses two people standing together outside the radius', async () => {
    const { a, b, request } = await verified()
    for (const who of [a, b]) expectStatus(await post(who, request, 'check-in', kmNorth(6)), 422, 'OUTSIDE_CAMPUS_AREA')
    assert.deepEqual(await confirmedBy(request), [])
    const stored = await reload(request)
    assert.ok(!stored.attendance.checkInStartedAt && !stored.attendance.checkedInAt)
  })

  it('accepts 4,999 metres and refuses 5,001 metres', async () => {
    const { a, b, request } = await verified()
    expectStatus(await post(a, request, 'check-in', kmNorth(5.001)), 422, 'OUTSIDE_CAMPUS_AREA')
    expectStatus(await post(a, request, 'check-in', kmNorth(4.999)), 200)
    expectStatus(await post(b, request, 'check-in', south(5.001)), 422, 'OUTSIDE_CAMPUS_AREA')
    expectStatus(await post(b, request, 'check-in', south(4.999)), 200)
  })

  it('judges each person alone: a refusal does not undo the other check-in', async () => {
    const { a, b, request } = await verified()
    expectStatus(await post(a, request, 'check-in', CAMPUS), 200)
    const refused = expectStatus(await post(b, request, 'check-in', kmNorth(12)), 422, 'OUTSIDE_CAMPUS_AREA')
    assert.ok(!/latitude|longitude|12\.[0-9]|77\.5/.test(refused.text), 'location returned')
    assert.deepEqual(Object.keys(refused.body).sort(), ['code', 'message'])
    assert.deepEqual(await confirmedBy(request), [String(a._id)])
    assert.equal((await view(b, request)).checkIn, 'PARTNER_WAITING_FOR_YOU')
    assert.equal(expectStatus(await post(b, request, 'check-in', CAMPUS), 200).body.state, 'VERIFIED')
  })

  it('takes no campus, radius or distance from the caller', async () => {
    const { a, request } = await verified()
    for (const extra of [{ radiusMetres: 1000000 }, { campus: kmNorth(50) }, { distance: 0 }, { withinCampus: true }]) {
      expectStatus(await post(a, request, 'check-in', { ...kmNorth(50), ...extra }), 400, 'VALIDATION_ERROR')
    }
    assert.deepEqual(await confirmedBy(request), [])
  })

  it('has a position check that detects positions but not timestamps', () => {
    for (const document of [{ latitude: 1 }, { a: [{ b: 12.90111 }] }, { a: { b: 77.51806 } }, { note: 'at 12.90111, 77.51806' }]) {
      assert.ok(holdsPosition(document))
    }
    for (const document of [{ at: new Date('2030-01-01T10:12:12.912Z') }, { at: '2030-01-01T10:12:12.912Z' }, { location: 'Library', durationMinutes: 60 }, { tokenHash: 'ab12e901f77a4501c12f8aa' }]) {
      assert.ok(!holdsPosition(document))
    }
  })

  it('never stores a position, whether accepted or refused', async () => {
    const { a, b, request } = await verified()
    await post(a, request, 'check-in', kmNorth(2))
    await post(b, request, 'check-in', kmNorth(8))
    await assertNoPositionStored()
    await post(b, request, 'check-in', south(2))
    await assertNoPositionStored()
  })

  it('counts one person once, however often they submit', async () => {
    const { a, request } = await verified()
    const results = await Promise.all(Array.from({ length: 5 }, () => post(a, request, 'check-in', CAMPUS)))
    assert.deepEqual(countByStatus(results), { 200: 1, 409: 4 })
    assert.deepEqual(await confirmedBy(request), [String(a._id)])
    assert.ok(!(await reload(request)).attendance.checkedInAt)
  })

  it('handles both participants at the same moment', async () => {
    const { a, b, request } = await verified()
    const results = await Promise.all([post(a, request, 'check-in', CAMPUS), post(b, request, 'check-in', CAMPUS)])
    assert.deepEqual(results.map((r) => r.body.state).sort(), ['VERIFIED', 'WAITING_FOR_PARTNER'])
    assert.ok((await reload(request)).attendance.checkedInAt)
  })

  it('keeps waiting for the partner until check-in closes', async () => {
    const { a, request } = await verified()
    const waiting = expectStatus(await post(a, request, 'check-in', CAMPUS), 200)
    assert.equal(waiting.body.expiresAt, (await reload(request)).endsAt.toISOString())
  })

  it('limits each user to 40 check-in, check-out and completion actions', async () => {
    const { a, request } = await verified()
    await resetLimits()
    for (let i = 0; i < 40; i++) assert.notEqual((await post(a, request, 'check-in', {})).status, 429)
    expectStatus(await post(a, request, 'complete'), 429, 'TOO_MANY_REQUESTS')
  })
})

describe('cancellation and check-in', () => {
  it('is still possible after the code, before check-in', async () => {
    const { a, b, request } = await meeting()
    await verifySessionCode(request, a, b)
    expectStatus(await post(a, request, 'cancel'), 200)
  })

  it('is blocked for both once anyone checks in', async () => {
    const { a, b, request } = await verified()
    await post(a, request, 'check-in', CAMPUS)
    expectStatus(await post(a, request, 'cancel'), 409, 'CHECK_IN_STARTED')
    expectStatus(await post(b, request, 'cancel'), 409, 'CHECK_IN_STARTED')
  })

  it('stays consistent when cancel and check-in race', async () => {
    const { a, b, request } = await verified()
    const [checkIn, cancel] = await Promise.all([post(a, request, 'check-in', CAMPUS), post(b, request, 'cancel')])
    assert.deepEqual([checkIn.status, cancel.status].sort(), [200, 409])
    const stored = await reload(request)
    assert.ok(!(stored.status === 'CANCELLED' && stored.attendance.checkInStartedAt))
  })
})

describe('check-out', () => {
  it('needs a completed check-in', async () => {
    const { a, request } = await verified()
    expectStatus(await post(a, request, 'check-out', CAMPUS), 409, 'NOT_CHECKED_IN')
  })

  it('opens after half the session has passed', async () => {
    const soon = await checkedIn(20)
    expectStatus(await post(soon.a, soon.request, 'check-out', CAMPUS), 409, 'TOO_EARLY')
    const later = await checkedIn(31)
    expectStatus(await post(later.a, later.request, 'check-out', CAMPUS), 200)
  })

  it('closes 2 hours after the end', async () => {
    const grace = await checkedIn(85, { startsInMinutes: -90 })
    expectStatus(await post(grace.a, grace.request, 'check-out', CAMPUS), 200)
    const late = await checkedIn(230, { startsInMinutes: -240 })
    expectStatus(await post(late.a, late.request, 'check-out', CAMPUS), 409, 'WINDOW_CLOSED')
  })

  it('requires each person to be within the campus radius, and cannot be repeated', async () => {
    const { a, b, request } = await checkedIn()
    expectStatus(await post(a, request, 'check-out', { latitude: 200, longitude: 0 }), 400)
    expectStatus(await post(a, request, 'check-out', kmNorth(5.001)), 422, 'OUTSIDE_CAMPUS_AREA')
    expectStatus(await post(a, request, 'check-out', kmNorth(4.999)), 200)
    expectStatus(await post(a, request, 'check-out', CAMPUS), 409, 'ALREADY_SUBMITTED')
    expectStatus(await post(b, request, 'check-out', south(30)), 422, 'OUTSIDE_CAMPUS_AREA')
    assert.deepEqual(await confirmedBy(request, 'checkOutBy'), [String(a._id)])
    expectStatus(await post(a, request, 'complete'), 409, 'NOT_CHECKED_OUT')
    // Almost 10 km from the first person, but within the radius
    assert.equal(expectStatus(await post(b, request, 'check-out', south(4.9)), 200).body.state, 'VERIFIED')
    expectStatus(await post(b, request, 'check-out', CAMPUS), 409, 'ALREADY_CHECKED_OUT')
    assert.equal((await reload(request)).status, 'ACCEPTED', 'must not complete by itself')
    await assertNoPositionStored()
  })

  it('keeps the pair locked until check-out closes', async () => {
    const { a, b, request } = await checkedIn(65, { startsInMinutes: -70, lock: true })
    const again = () => call(a, 'POST', '/api/sessions/requests', { body: requestBody(b) })
    expectStatus(await again(), 409, 'ACTIVE_REQUEST_EXISTS')
    await alter(request, { endsAt: new Date(Date.now() - 180 * MINUTE) })
    expectStatus(await again(), 201)
  })
})

describe('verification privacy', () => {
  it('returns no coordinates, hashes, emails or database IDs', () => assertResponsesPrivate())

  it('writes no codes or coordinates to application output', () => {
    assert.ok(secrets.length > 5)
    assertNotLogged(...secrets, CAMPUS.latitude, CAMPUS.longitude)
    assert.ok(!/latitude|longitude/i.test(logs.join('\n')))
  })
})
