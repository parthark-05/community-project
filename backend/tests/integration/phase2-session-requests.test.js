import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SessionRequest } from '../../src/models/SessionRequest.js'
import { alter, assertResponsesPrivate, call, CAMPUS, countByStatus, createSession, createUser, expectStatus, MINUTE, people, person, requestBody, resetLimits, sessionUrl, useTestApp } from '../helpers/harness.js'

useTestApp()

const send = (from, body) => call(from, 'POST', '/api/sessions/requests', { body })
const act = (who, request, action) => call(who, 'POST', sessionUrl(request, action), action === 'accept' ? { body: CAMPUS } : {})
const list = async (who, path) => expectStatus(await call(who, 'GET', `/api/sessions/${path}`), 200).body
const ids = (body) => body.results.map((r) => r.publicId)

async function pending() {
  const [a, b] = await people(2)
  const { body } = expectStatus(await send(a, requestBody(b)), 201)
  return { a, b, request: body.request }
}

describe('access to session requests', () => {
  const routes = [['POST', '/requests'], ['GET', '/requests/incoming'], ['GET', '/requests/outgoing'], ['GET', '/upcoming'], ['GET', '/pending'], ['GET', '/past'], ['POST', '/requests/x/accept'], ['POST', '/requests/x/decline'], ['POST', '/requests/x/cancel']]

  it('requires sign-in on every route', async () => {
    for (const [method, path] of routes) expectStatus(await call(null, method, `/api/sessions${path}`), 401)
  })

  it('requires a completed profile on every route', async () => {
    const incomplete = await person({ complete: false })
    for (const [method, path] of routes) expectStatus(await call(incomplete, method, `/api/sessions${path}`), 403, 'PROFILE_NOT_COMPLETED')
  })
})

describe('creating a request', () => {
  it('creates a pending request with India date and time', async () => {
    const [a, b] = await people(2)
    const body = requestBody(b, { message: '  Hello  ' })
    const r = expectStatus(await send(a, body), 201)
    const { request } = r.body
    assert.equal(request.status, 'PENDING')
    assert.equal(request.direction, 'outgoing')
    assert.equal(request.date, body.date)
    assert.equal(request.startTime, body.startTime)
    assert.equal(request.message, 'Hello')
    assert.equal(request.participant.publicId, b.id)
    assert.equal(r.headers.get('cache-control'), 'no-store')
    assert.deepEqual(Object.keys(request.participant).sort(), ['admissionYear', 'branch', 'name', 'publicId'])
  })

  it('takes the requester and status from the server only', async () => {
    const [a, b, c] = await people(3)
    for (const extra of [{ requester: c.id }, { requesterId: String(c._id) }, { status: 'ACCEPTED' }]) {
      expectStatus(await send(a, requestBody(b, extra)), 400, 'VALIDATION_ERROR')
    }
    assert.equal(await SessionRequest.countDocuments({ requester: c._id }), 0)
  })

  it('validates every field', async () => {
    const [a, b] = await people(2)
    for (const body of [{}, requestBody(b, { durationMinutes: 5 }), requestBody(b, { location: '' }), requestBody(b, { date: '2020-01-01' }), requestBody(b, { startTime: '99:99' }), requestBody(b, { message: 'x'.repeat(301) }), requestBody(b, {}, 100 * 24 * 60)]) {
      expectStatus(await send(a, body), 400, 'VALIDATION_ERROR')
    }
  })

  it('refuses a request to yourself', async () => {
    const a = await person()
    expectStatus(await send(a, requestBody(a)), 400, 'CANNOT_REQUEST_SELF')
  })

  it('gives one answer for every unavailable recipient', async () => {
    const a = await person()
    const targets = [await createUser({ verified: false }), await createUser({ complete: false }), { id: '00000000-0000-4000-8000-000000000000' }, { id: 'nonsense' }]
    targets.push({ id: String((await createUser())._id) }) // a database ID is not accepted
    for (const target of targets) expectStatus(await send(a, requestBody(target)), 404, 'RECIPIENT_NOT_FOUND')
  })

  it('allows one active request per pair, in either direction', async () => {
    const { a, b } = await pending()
    expectStatus(await send(a, requestBody(b)), 409, 'ACTIVE_REQUEST_EXISTS')
    expectStatus(await send(b, requestBody(a)), 409, 'ACTIVE_REQUEST_EXISTS')
  })

  it('creates exactly one when many are sent at once', async () => {
    const [a, b] = await people(2)
    const results = await Promise.all([a, b, a, b, a, b].map((from) => send(from, requestBody(from === a ? b : a))))
    assert.deepEqual(countByStatus(results), { 201: 1, 409: 5 })
  })

  it('limits each user to 20 requests', async () => {
    const [a, b] = await people(2)
    await resetLimits()
    assert.ok((await Promise.all(Array.from({ length: 20 }, () => send(a, {})))).every((r) => r.status === 400))
    expectStatus(await send(a, {}), 429, 'TOO_MANY_REQUESTS')
    expectStatus(await send(b, {}), 400)
  })
})

describe('answering and cancelling', () => {
  it('lets only the recipient accept or decline', async () => {
    const { a, b, request } = await pending()
    for (const action of ['accept', 'decline']) {
      expectStatus(await act(a, request, action), 403, 'NOT_RECIPIENT')
      expectStatus(await act(await person(), request, action), 404, 'REQUEST_NOT_FOUND')
    }
    const { body } = expectStatus(await act(b, request, 'accept'), 200)
    assert.equal(body.request.status, 'ACCEPTED')
    assert.ok(body.request.respondedAt)
  })

  it('requires the recipient to be within the campus radius to accept', async () => {
    const { b, request } = await pending()
    const outside = await call(b, 'POST', sessionUrl(request, 'accept'), { body: { latitude: 0, longitude: 0 } })
    expectStatus(outside, 422, 'OUTSIDE_CAMPUS_AREA')
    assert.equal((await SessionRequest.findOne({ publicId: request.publicId })).status, 'PENDING')
    expectStatus(await act(b, request, 'accept'), 200)
  })

  it('hides requests from outsiders and unknown IDs', async () => {
    const { request } = await pending()
    expectStatus(await act(await person(), request, 'cancel'), 404, 'REQUEST_NOT_FOUND')
    const a = await person()
    expectStatus(await act(a, { publicId: 'abc' }, 'cancel'), 404)
    const stored = await SessionRequest.findOne({ publicId: request.publicId })
    expectStatus(await act(a, { publicId: String(stored._id) }, 'cancel'), 404)
  })

  it('refuses changes that do not follow the status rules', async () => {
    const { a, b, request } = await pending()
    expectStatus(await act(b, request, 'decline'), 200)
    for (const [who, action] of [[b, 'accept'], [b, 'decline'], [a, 'cancel'], [b, 'cancel']]) {
      expectStatus(await act(who, request, action), 409, 'INVALID_STATUS')
    }
  })

  it('lets either participant cancel, and says who did', async () => {
    const { a, b, request } = await pending()
    expectStatus(await act(b, request, 'accept'), 200)
    const { body } = expectStatus(await act(a, request, 'cancel'), 200)
    assert.equal(body.request.status, 'CANCELLED')
    assert.equal(body.request.cancelledBy, 'me')
    assert.equal((await list(b, 'requests/incoming')).results[0].cancelledBy, 'them')
  })

  it('applies only one of simultaneous accept and decline', async () => {
    const { b, request } = await pending()
    const results = await Promise.all([act(b, request, 'accept'), act(b, request, 'decline'), act(b, request, 'accept'), act(b, request, 'decline')])
    assert.deepEqual(countByStatus(results), { 200: 1, 409: 3 })
  })

  it('applies only one of simultaneous cancellations', async () => {
    const { a, b, request } = await pending()
    const results = await Promise.all([act(a, request, 'cancel'), act(b, request, 'cancel')])
    assert.deepEqual(countByStatus(results), { 200: 1, 409: 1 })
  })

  it('allows a new request after decline or cancellation', async () => {
    const { a, b, request } = await pending()
    await act(b, request, 'decline')
    const next = expectStatus(await send(b, requestBody(a)), 201).body.request
    await act(b, next, 'cancel')
    expectStatus(await send(a, requestBody(b)), 201)
  })
})

describe('time rules', () => {
  it('expires an unanswered request at its start time and frees the pair', async () => {
    const [a, b] = await people(2)
    const old = await createSession(a, b, { status: 'PENDING', startsInMinutes: -5, lock: true })
    expectStatus(await act(b, old, 'accept'), 409, 'REQUEST_EXPIRED')
    expectStatus(await act(b, old, 'decline'), 409, 'REQUEST_EXPIRED')
    assert.equal((await list(b, 'requests/incoming')).results[0].expired, true)
    expectStatus(await send(a, requestBody(b)), 201)
  })

  it('refuses to cancel a session that has ended, and frees the pair', async () => {
    const [a, b] = await people(2)
    const ended = await createSession(a, b, { startsInMinutes: -120, lock: true })
    expectStatus(await act(a, ended, 'cancel'), 409, 'REQUEST_EXPIRED')
    expectStatus(await send(a, requestBody(b)), 201)
  })
})

describe('lists', () => {
  it('sorts requests into incoming, outgoing, pending, upcoming and past', async () => {
    const [a, b, c, d, e] = await people(5)
    const waiting = await createSession(b, a, { status: 'PENDING', startsInMinutes: 300 })
    const soon = await createSession(a, c, { startsInMinutes: 100 })
    const later = await createSession(d, a, { startsInMinutes: 500 })
    const ended = await createSession(a, e, { startsInMinutes: -500 })
    const cancelled = await createSession(a, e, { status: 'CANCELLED' })

    assert.deepEqual(ids(await list(a, 'pending')), [waiting.publicId])
    assert.deepEqual(ids(await list(a, 'upcoming')), [soon.publicId, later.publicId])
    assert.deepEqual(ids(await list(a, 'past')), [ended.publicId])
    assert.deepEqual(ids(await list(a, 'requests/incoming')).sort(), [waiting.publicId, later.publicId].sort())
    assert.deepEqual(ids(await list(a, 'requests/outgoing')).sort(), [soon.publicId, ended.publicId, cancelled.publicId].sort())
    for (const path of ['pending', 'upcoming', 'past', 'requests/incoming']) assert.ok(!ids(await list(c, path)).includes(waiting.publicId))
  })

  it('pages lists and refuses invalid parameters', async () => {
    const [a, ...others] = await people(4)
    for (const [i, other] of others.entries()) {
      const request = await createSession(a, other, { startsInMinutes: 100 + i })
      await alter(request, { createdAt: new Date(Date.now() + i * MINUTE) })
    }
    const page = await list(a, 'requests/outgoing?limit=2&page=2')
    assert.equal(page.results.length, 1)
    assert.deepEqual(page.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 })
    expectStatus(await call(a, 'GET', '/api/sessions/upcoming?limit=100'), 400, 'VALIDATION_ERROR')
    expectStatus(await call(a, 'GET', '/api/sessions/past?status=x'), 400, 'VALIDATION_ERROR')
  })

  it('never exposes emails or database IDs', () => assertResponsesPrivate())
})
