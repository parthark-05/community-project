// Location-based session completion. Test timestamps are moved to avoid real waiting.
import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { RewardBalance } from '../../src/models/RewardBalance.js'
import { SessionRequest } from '../../src/models/SessionRequest.js'
import { call, CAMPUS, createSession, expectStatus, kmNorth, MINUTE, people, person, sessionUrl, useTestApp } from '../helpers/harness.js'

useTestApp()

const post = (who, request, action, body = CAMPUS) => call(who, 'POST', sessionUrl(request, action), { body })
const end = (who, request, point = CAMPUS) => post(who, request, 'end', point)
const readyToEnd = async (a, b) => createSession(a, b, { startsInMinutes: -65, duration: 60 })

function containsCoordinates(value, key = '') {
  if (/^(latitude|longitude|coordinates|lat|lng)$/i.test(key)) return true
  if (typeof value === 'number') return (value > 12.8 && value < 13) || (value > 77.4 && value < 77.6)
  if (Array.isArray(value)) return value.some((item) => containsCoordinates(item))
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.entries(value).some(([name, item]) => containsCoordinates(item, name))
  return false
}

describe('location-based session completion', () => {
  it('requires a participant with a completed profile', async () => {
    const [a, b] = await people(2)
    const request = await readyToEnd(a, b)
    const outsider = await person()
    const incomplete = await person({ complete: false })
    for (const [method, action, body] of [
      ['GET', 'verification'],
      ['POST', 'end', CAMPUS],
      ['GET', 'feedback'],
    ]) {
      const attempt = (who) => call(who, method, sessionUrl(request, action), body ? { body } : {})
      expectStatus(await attempt(null), 401)
      expectStatus(await attempt(outsider), 404, 'REQUEST_NOT_FOUND')
      expectStatus(await attempt(incomplete), 403, 'PROFILE_NOT_COMPLETED')
    }
  })

  it('shows only end-check progress and opens checks at the scheduled end', async () => {
    const [a, b] = await people(2)
    const request = await createSession(a, b)
    const response = expectStatus(await call(a, 'GET', sessionUrl(request, 'verification')), 200)
    assert.equal(response.body.verification.endLocation, 'NOT_STARTED')
    assert.ok(new Date(response.body.verification.endLocationOpensAt) > new Date())
    assert.equal(JSON.stringify(response.body).includes('latitude'), false)
    expectStatus(await end(a, request), 409, 'TOO_EARLY')
  })

  it('rejects malformed and out-of-zone locations without storing them', async () => {
    const [a, b] = await people(2)
    const request = await readyToEnd(a, b)
    for (const body of [{}, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: 181 }, { latitude: '12', longitude: 77 }, { ...CAMPUS, userId: b.id }]) {
      expectStatus(await post(a, request, 'end', body), 400, 'VALIDATION_ERROR')
    }
    expectStatus(await end(a, request, kmNorth(6)), 422, 'OUTSIDE_CAMPUS_AREA')
    const saved = await SessionRequest.findById(request._id).lean()
    assert.equal(saved.attendance?.endConfirmedBy?.length ?? 0, 0)
  })

  it('waits for both students, then completes and awards learner and teacher XP', async () => {
    const [learner, teacher] = await people(2)
    const request = await readyToEnd(learner, teacher)
    const first = expectStatus(await end(learner, request, kmNorth(1)), 200)
    assert.equal(first.body.state, 'WAITING_FOR_PARTNER')
    assert.equal(expectStatus(await call(learner, 'GET', sessionUrl(request, 'verification')), 200).body.verification.endLocation, 'WAITING_FOR_PARTNER')
    const second = expectStatus(await end(teacher, request, kmNorth(-1)), 200)
    assert.equal(second.body.state, 'COMPLETED')
    assert.equal(second.body.request.status, 'COMPLETED')
    assert.equal(second.body.rewards.xp, 75)
    assert.equal((await RewardBalance.findOne({ user: learner._id })).xp, 50)
    assert.equal((await RewardBalance.findOne({ user: teacher._id })).xp, 75)
    assert.equal((await SessionRequest.findById(request._id).lean()).attendance.endConfirmedBy.length, 2)
  })

  it('accepts both locations independently and never saves coordinates', async () => {
    const [a, b] = await people(2)
    const request = await readyToEnd(a, b)
    expectStatus(await end(a, request, kmNorth(4.9)), 200)
    expectStatus(await end(b, request, kmNorth(-4.9)), 200)
    for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
      const documents = await mongoose.connection.db.collection(name).find({}).toArray()
      assert.ok(!documents.some((document) => containsCoordinates(document)), `location coordinates were saved in ${name}`)
    }
  })
})
