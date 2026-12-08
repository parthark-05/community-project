// The path behind the dashboard session tracker: an accepted session after its scheduled
// end, two end-location confirmations, then feedback and optional credit gifting.
// Test timestamps are moved instead of waiting.
import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Feedback } from '../../src/models/Feedback.js'
import { VERIFICATION_RULES } from '../../src/utils/sessionRules.js'
import { call, CAMPUS, createSession, createUser, expectStatus, kmNorth, MINUTE, people, person, sessionUrl, signIn, skill, useTestApp } from '../helpers/harness.js'

useTestApp()

const profileSetupBody = { name: 'Welcome Student', bio: '', skillsToTeach: [skill('Guitar')], skillsToLearn: [skill('Pottery')], availability: ['Weekends'] }
const endedMinutesAgo = (minutes, duration = 60) => ({ startsInMinutes: -(minutes + duration), duration })
const list = async (who, name) => expectStatus(await call(who, 'GET', `/api/sessions/${name}`), 200).body.results
const find = (results, request) => results.find((item) => item.publicId === request.publicId)
const end = (who, request, point = CAMPUS) => call(who, 'POST', sessionUrl(request, 'end'), { body: point })
const verification = async (who, request) => expectStatus(await call(who, 'GET', sessionUrl(request, 'verification')), 200).body.verification
const feedback = (who, request) => call(who, 'GET', sessionUrl(request, 'feedback'))
const give = (who, request, body) => call(who, 'POST', sessionUrl(request, 'feedback'), { body })
const balance = async (who) => expectStatus(await call(who, 'GET', '/api/rewards/balance'), 200).body.balance

describe('an accepted session after its scheduled end', () => {
  it('leaves upcoming but stays in past as ACCEPTED, so the tracker must read both lists', async () => {
    const [a, b] = await people(2)
    const request = await createSession(a, b, endedMinutesAgo(5))
    for (const who of [a, b]) {
      assert.equal(find(await list(who, 'upcoming'), request), undefined)
      const entry = find(await list(who, 'past'), request)
      assert.equal(entry.status, 'ACCEPTED')
      assert.ok(new Date(entry.endsAt) <= new Date())
      assert.equal(entry.completedAt, null)
    }
  })

  it('can still be confirmed for two hours after the scheduled end', async () => {
    const windowMinutes = VERIFICATION_RULES.checkOutGraceMs / MINUTE
    assert.equal(windowMinutes, 120)

    const [a, b] = await people(2)
    const inside = await createSession(a, b, endedMinutesAgo(windowMinutes - 1))
    const state = await verification(a, inside)
    assert.equal(state.status, 'ACCEPTED')
    assert.equal(state.endLocation, 'NOT_STARTED')
    assert.ok(new Date(state.endLocationOpensAt) <= new Date())
    assert.ok(new Date(state.endLocationClosesAt) > new Date())
    expectStatus(await end(a, inside), 200)

    const [c, d] = await people(2)
    const outside = await createSession(c, d, endedMinutesAgo(windowMinutes + 1))
    assert.ok(new Date((await verification(c, outside)).endLocationClosesAt) <= new Date())
    expectStatus(await end(c, outside), 409, 'WINDOW_CLOSED')
    // It is not completed or removed by time alone
    assert.equal(find(await list(c, 'past'), outside).status, 'ACCEPTED')
  })
})

describe('two location confirmations and the feedback form', () => {
  it('opens feedback for both students only after the second confirmation', async () => {
    const learner = await signIn(await createUser({ complete: false }))
    expectStatus(await call(learner, 'POST', '/api/profile', { body: profileSetupBody }), 201)
    const teacher = await person()
    const request = await createSession(learner, teacher, endedMinutesAgo(5))
    assert.deepEqual(await balance(learner), { credits: 10, xp: 15 }) // Welcome Credits and XP

    // Nobody has confirmed: no feedback form
    for (const who of [learner, teacher]) {
      expectStatus(await feedback(who, request), 409, 'SESSION_NOT_COMPLETED')
      expectStatus(await give(who, request, { rating: 5 }), 409, 'SESSION_NOT_COMPLETED')
    }

    // First confirmation: still accepted and still no feedback form for either student
    const first = expectStatus(await end(learner, request, kmNorth(1)), 200)
    assert.equal(first.body.state, 'WAITING_FOR_PARTNER')
    assert.equal((await verification(learner, request)).endLocation, 'WAITING_FOR_PARTNER')
    assert.equal((await verification(teacher, request)).endLocation, 'PARTNER_WAITING_FOR_YOU')
    for (const who of [learner, teacher]) {
      assert.equal(find(await list(who, 'past'), request).status, 'ACCEPTED')
      expectStatus(await feedback(who, request), 409, 'SESSION_NOT_COMPLETED')
    }
    expectStatus(await give(learner, request, { rating: 5 }), 409, 'SESSION_NOT_COMPLETED')

    // Second confirmation completes the session for both
    const second = expectStatus(await end(teacher, request, kmNorth(-1)), 200)
    assert.equal(second.body.state, 'COMPLETED')
    assert.equal(second.body.request.status, 'COMPLETED')
    for (const who of [learner, teacher]) {
      const entry = find(await list(who, 'past'), request)
      assert.equal(entry.status, 'COMPLETED')
      assert.ok(entry.completedAt)
      assert.equal(find(await list(who, 'upcoming'), request), undefined)
      const form = expectStatus(await feedback(who, request), 200).body
      assert.equal(form.submitted, null)
    }

    // Completion earns XP, never credits
    assert.deepEqual(await balance(learner), { credits: 10, xp: 65 })
    assert.deepEqual(await balance(teacher), { credits: 0, xp: 75 })
  })
})

describe('learner credit gifting', () => {
  async function completedWithWelcomeCredits() {
    const learner = await signIn(await createUser({ complete: false }))
    expectStatus(await call(learner, 'POST', '/api/profile', { body: profileSetupBody }), 201)
    const teacher = await person()
    const request = await createSession(learner, teacher, endedMinutesAgo(5))
    expectStatus(await end(learner, request), 200)
    expectStatus(await end(teacher, request, kmNorth(1)), 200)
    return { learner, teacher, request }
  }

  it('is optional: feedback without credits moves nothing', async () => {
    const { learner, teacher, request } = await completedWithWelcomeCredits()
    const response = expectStatus(await give(learner, request, { rating: 4, comment: 'Clear and patient' }), 201)
    assert.deepEqual(response.body.creditTransfer, { sent: 0, received: 0 })
    assert.deepEqual(await balance(learner), { credits: 10, xp: 65 })
    assert.deepEqual(await balance(teacher), { credits: 0, xp: 75 })
  })

  it('sends up to 10 credits from learner to instructor, never more, never from the instructor', async () => {
    const { learner, teacher, request } = await completedWithWelcomeCredits()
    expectStatus(await give(teacher, request, { rating: 5, creditsToGive: 1 }), 403, 'CREDITS_ONLY_LEARNER')
    expectStatus(await give(learner, request, { rating: 5, creditsToGive: 11 }), 400, 'VALIDATION_ERROR')
    expectStatus(await give(learner, request, { rating: 5, creditsToGive: -1 }), 400, 'VALIDATION_ERROR')
    assert.equal(await Feedback.countDocuments({ sessionRequest: request._id }), 0)
    assert.deepEqual(await balance(learner), { credits: 10, xp: 65 })

    const response = expectStatus(await give(learner, request, { rating: 5, creditsToGive: 10 }), 201)
    assert.deepEqual(response.body.creditTransfer, { sent: 10, received: 10 })
    assert.deepEqual(await balance(learner), { credits: 0, xp: 65 })
    assert.deepEqual(await balance(teacher), { credits: 10, xp: 75 })

    // A repeat cannot send credits twice
    expectStatus(await give(learner, request, { rating: 5, creditsToGive: 1 }), 409)
    assert.deepEqual(await balance(teacher), { credits: 10, xp: 75 })
  })
})
