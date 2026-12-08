import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { Feedback } from '../../src/models/Feedback.js'
import { RewardBalance } from '../../src/models/RewardBalance.js'
import { RewardTransaction } from '../../src/models/RewardTransaction.js'
import { FEEDBACK_RULES, REWARD_REASONS, REWARD_RULES } from '../../src/utils/rewardRules.js'
import { alter, assertNotLogged, assertResponsesPrivate, call, countByStatus, createSession, createUser, expectStatus, kmNorth, MINUTE, people, person, reload, resetLimits, sessionUrl, useTestApp, CAMPUS, signIn, skill } from '../helpers/harness.js'

useTestApp()

const session = REWARD_RULES[REWARD_REASONS.SESSION]
const feedbackReward = REWARD_RULES[REWARD_REASONS.FEEDBACK]
const give = (who, request, body = { rating: 5 }) => call(who, 'POST', sessionUrl(request, 'feedback'), { body })
const seen = async (who, request) => expectStatus(await call(who, 'GET', sessionUrl(request, 'feedback')), 200).body
const balance = async (who) => expectStatus(await call(who, 'GET', '/api/rewards/balance'), 200).body.balance
const received = async (who, query = '') => expectStatus(await call(who, 'GET', `/api/feedback/received${query}`), 200).body
const profileBody = { name: 'Welcome Student', bio: '', skillsToTeach: [skill('Guitar')], skillsToLearn: [skill('Pottery')], availability: ['Weekends'] }

async function attended() {
  const [a, b] = await people(2)
  const request = await createSession(a, b, { lock: true, startsInMinutes: -65, duration: 60 })
  return { a, b, request }
}
async function finish(a, b, request) {
  expectStatus(await call(a, 'POST', sessionUrl(request, 'end'), { body: CAMPUS }), 200)
  return expectStatus(await call(b, 'POST', sessionUrl(request, 'end'), { body: kmNorth(1) }), 200)
}
async function done() {
  const { a, b, request } = await attended()
  await finish(a, b, request)
  return { a, b, request }
}

// Balances must always equal the sum of the history, with an unbroken running total
async function assertConsistent(...users) {
  for (const user of users) {
    const stored = await RewardBalance.findOne({ user: user._id }).lean()
    for (const [kind, field] of [['CREDIT', 'credits'], ['XP', 'xp']]) {
      const entries = await RewardTransaction.find({ user: user._id, kind }).sort({ createdAt: 1, _id: 1 }).lean()
      let running = 0
      for (const entry of entries) {
        const amount = field === 'credits' && entry.reason === REWARD_REASONS.CREDIT_GIFT_SENT ? -entry.amount : entry.amount
        assert.equal(entry.balanceAfter, (running += amount), `${field} history chain`)
      }
      assert.equal(stored?.[field] ?? 0, running, `${field} balance`)
    }
  }
}

describe('completion', () => {
  it('never happens just because time passed', async () => {
    const [a, b] = await people(2)
    const gone = await createSession(a, b, { startsInMinutes: -600 })
    const past = (await call(a, 'GET', '/api/sessions/past')).body.results
    assert.equal(past[0].status, 'ACCEPTED')
    assert.equal((await reload(gone)).status, 'ACCEPTED')
    expectStatus(await call(a, 'POST', sessionUrl(gone, 'end'), { body: CAMPUS }), 409, 'WINDOW_CLOSED')
    assert.deepEqual(await balance(a), { credits: 0, xp: 0 })
  })

  it('awards both participants and releases the pair', async () => {
    const { a, b, request } = await attended()
    const r = await finish(a, b, request)
    assert.equal(r.body.request.status, 'COMPLETED')
    assert.ok(r.body.request.completedAt)
    assert.equal(r.body.rewards.xp, 75)
    assert.deepEqual(await balance(a), { credits: 0, xp: 50 })
    assert.deepEqual(await balance(b), { credits: 0, xp: 75 })
    assert.equal((await reload(request)).activeKey, undefined)
    await assertConsistent(a, b)
  })

  it('is final', async () => {
    const { a, b, request } = await done()
    expectStatus(await call(b, 'POST', sessionUrl(request, 'end'), { body: CAMPUS }), 409, 'INVALID_STATUS')
    for (const action of ['cancel', 'accept', 'decline']) {
      const options = action === 'accept' ? { body: CAMPUS } : {}
      expectStatus(await call(b, 'POST', sessionUrl(request, action), options), 409, 'INVALID_STATUS')
    }
    const lists = await Promise.all(['past', 'upcoming', 'pending'].map((l) => call(a, 'GET', `/api/sessions/${l}`)))
    assert.deepEqual(lists.map((l) => l.body.results.length), [1, 0, 0])
  })

  it('rejects caller-supplied reward or status fields on completion and feedback', async () => {
    const { a, b, request } = await done()
    expectStatus(await give(a, request, { rating: 5, credits: 9999, status: 'COMPLETED' }), 400, 'VALIDATION_ERROR')
    for (const method of ['POST', 'PATCH', 'DELETE']) expectStatus(await call(a, method, '/api/rewards/balance', { body: { credits: 100 } }), 404)
    assert.deepEqual(await balance(a), { credits: 0, xp: 50 })
    assert.deepEqual(await balance(b), { credits: 0, xp: 75 })
  })
})

describe('daily limit and shared participants', () => {
  it('rewards one session per pair per day', async () => {
    const { a, b } = await done()
    const second = await createSession(b, a, { startsInMinutes: -65, duration: 60 })
    const r = await finish(b, a, second)
    assert.equal(r.body.rewards.xp, 0)
    assert.equal((await balance(a)).xp, 50)
  })

  it('keeps to the limit when two sessions of a pair complete at once', async () => {
    const [a, b] = await people(2)
    const one = await createSession(a, b, { startsInMinutes: -65, duration: 60 })
    const two = await createSession(b, a, { startsInMinutes: -65, duration: 60 })
    const results = await Promise.all([finish(a, b, one), finish(b, a, two)])
    assert.ok(results.every((r) => r.status === 200))
    assert.equal((await balance(a)).xp + (await balance(b)).xp, 125)
    await assertConsistent(a, b)
  })

  it('pays a shared participant for both partners completing at once', async () => {
    const [a, b, shared] = await people(3)
    const one = await createSession(a, shared, { startsInMinutes: -65, duration: 60 })
    const two = await createSession(b, shared, { startsInMinutes: -65, duration: 60 })
    const results = await Promise.all([finish(a, shared, one), finish(b, shared, two)])
    assert.ok(results.every((r) => r.status === 200))
    assert.equal((await balance(shared)).xp, 150)
    await assertConsistent(a, b, shared)
  })
})

describe('reward history', () => {
  it('shows only your own entries, newest first, in pages', async () => {
    const { a, request } = await done()
    await give(a, request)
    const { body } = expectStatus(await call(a, 'GET', '/api/rewards/transactions'), 200)
    assert.equal(body.pagination.total, 1)
    assert.equal(body.results[0].reason, REWARD_REASONS.SESSION)
    for (const entry of body.results) {
      assert.deepEqual(Object.keys(entry).sort(), ['amount', 'balanceAfter', 'createdAt', 'kind', 'publicId', 'reason', 'sessionRequestId'])
      assert.equal(entry.sessionRequestId, request.publicId)
    }
    assert.equal((await call(a, 'GET', '/api/rewards/transactions?limit=2&page=2')).body.results.length, 0)
    assert.equal((await call(await person(), 'GET', '/api/rewards/transactions')).body.results.length, 0)
    expectStatus(await call(a, 'GET', '/api/rewards/transactions?page=0'), 400, 'VALIDATION_ERROR')
    expectStatus(await call(a, 'GET', `/api/rewards/transactions?userId=${a.id}`), 400, 'VALIDATION_ERROR')
  })

  it('cannot hold the same award twice', async () => {
    const { a } = await done()
    const entry = await RewardTransaction.collection.findOne({ user: a._id })
    await assert.rejects(
      RewardTransaction.collection.insertOne({ ...entry, _id: new mongoose.Types.ObjectId(), publicId: 'duplicate' }),
      (error) => error.code === 11000,
    )
  })

  it('requires sign-in and a completed profile', async () => {
    const incomplete = await person({ complete: false })
    for (const path of ['/api/rewards/balance', '/api/rewards/transactions', '/api/feedback/received', `/api/feedback/students/${incomplete.id}/rating`]) {
      expectStatus(await call(null, 'GET', path), 401)
      expectStatus(await call(incomplete, 'GET', path), 403, 'PROFILE_NOT_COMPLETED')
    }
  })

  it('limits each user to 200 reads', async () => {
    const a = await person()
    await resetLimits()
    for (let i = 0; i < 200; i += 20) {
      const batch = await Promise.all(Array.from({ length: 20 }, () => call(a, 'GET', '/api/rewards/balance')))
      assert.ok(batch.every((r) => r.status === 200))
    }
    expectStatus(await call(a, 'GET', '/api/feedback/received'), 429, 'TOO_MANY_REQUESTS')
  })
})

describe('feedback', () => {
  it('is only for completed sessions', async () => {
    const [a, b] = await people(2)
    for (const status of ['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED']) {
      const request = await createSession(a, b, { status })
      expectStatus(await give(a, request), 409, 'SESSION_NOT_COMPLETED')
      expectStatus(await call(a, 'GET', sessionUrl(request, 'feedback')), 409, 'SESSION_NOT_COMPLETED')
    }
  })

  it('is only for participants', async () => {
    const { request } = await done()
    const outsider = await person()
    expectStatus(await give(outsider, request), 404, 'REQUEST_NOT_FOUND')
    expectStatus(await call(outsider, 'GET', sessionUrl(request, 'feedback')), 404)
  })

  it('validates rating and comment, and takes nothing else from the caller', async () => {
    const { a, b, request } = await done()
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: '5' }, { rating: 5, comment: 'x'.repeat(FEEDBACK_RULES.commentMax + 1) }, { rating: 5, recipient: b.id }, { rating: 5, xp: 1000 }, { rating: 5, creditsToGive: -1 }, { rating: 5, creditsToGive: 11 }]) {
      expectStatus(await give(a, request, body), 400, 'VALIDATION_ERROR')
    }
    assert.equal(await Feedback.countDocuments({ sessionRequest: request._id }), 0)
  })

  it('lets the learner gift welcome credits to the instructor with feedback', async () => {
    const learner = await signIn(await createUser({ complete: false }))
    expectStatus(await call(learner, 'POST', '/api/profile', { body: profileBody }), 201)
    const teacher = await person()
    const request = await createSession(learner, teacher, { startsInMinutes: -65, duration: 60 })
    await finish(learner, teacher, request)

    const response = expectStatus(await give(learner, request, { rating: 5, creditsToGive: 7 }), 201)
    assert.deepEqual(response.body.creditTransfer, { sent: 7, received: 7 })
    assert.deepEqual(await balance(learner), { credits: 3, xp: 65 })
    assert.deepEqual(await balance(teacher), { credits: 7, xp: 75 })
    await assertConsistent(learner, teacher)
  })

  it('does not let the instructor gift credits or overspend the learner balance', async () => {
    const { a, b, request } = await done()
    expectStatus(await give(b, request, { rating: 5, creditsToGive: 1 }), 403, 'CREDITS_ONLY_LEARNER')
    expectStatus(await give(a, request, { rating: 5, creditsToGive: 1 }), 409, 'INSUFFICIENT_RECOGNITION_CREDITS')
    assert.equal(await Feedback.countDocuments({ sessionRequest: request._id }), 0)
    assert.deepEqual(await balance(a), { credits: 0, xp: 50 })
    assert.deepEqual(await balance(b), { credits: 0, xp: 75 })
  })

  it('accepts a single credit transfer when feedback requests arrive at once', async () => {
    const learner = await signIn(await createUser({ complete: false }))
    expectStatus(await call(learner, 'POST', '/api/profile', { body: profileBody }), 201)
    const teacher = await person()
    const request = await createSession(learner, teacher, { startsInMinutes: -65, duration: 60 })
    await finish(learner, teacher, request)
    const results = await Promise.all(Array.from({ length: 5 }, () => give(learner, request, { rating: 5, creditsToGive: 4 })))
    assert.deepEqual(countByStatus(results), { 201: 1, 409: 4 })
    assert.deepEqual(await balance(learner), { credits: 6, xp: 65 })
    assert.deepEqual(await balance(teacher), { credits: 4, xp: 75 })
    assert.equal(await RewardTransaction.countDocuments({ sessionRequest: request._id, reason: REWARD_REASONS.CREDIT_GIFT_SENT }), 1)
    await assertConsistent(learner, teacher)
  })

  it('stays hidden until both have written', async () => {
    const { a, b, request } = await done()
    const first = expectStatus(await give(a, request, { rating: 4, comment: '  Very helpful ' }), 201)
    assert.equal(first.body.visibleToOther, false)
    assert.equal(first.body.feedback.comment, 'Very helpful')
    assert.equal(first.body.rewards.xp, feedbackReward.xp)
    const hidden = await seen(b, request)
    assert.deepEqual([hidden.received, hidden.submitted], [null, null])
    assert.equal((await received(b)).summary.count, 0)
    expectStatus(await give(b, request, { rating: 5 }), 201)
    assert.equal((await seen(a, request)).received.rating, 5)
    assert.equal((await seen(b, request)).received.rating, 4)
  })

  it('is accepted once per participant, even sent at once', async () => {
    const { a, b, request } = await done()
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => give(a, request)))
    assert.deepEqual(countByStatus(results), { 201: 1, 409: 4 })
    expectStatus(await give(a, request, { rating: 1 }), 409, 'FEEDBACK_ALREADY_SUBMITTED')
    assert.equal(await Feedback.countDocuments({ sessionRequest: request._id, author: a._id }), 1)
    assert.deepEqual(await balance(a), { credits: 0, xp: 50 + feedbackReward.xp })
    await assertConsistent(a, b)
  })

  it('reveals both when submitted at the same moment', async () => {
    const { a, b, request } = await done()
    const results = await Promise.all([give(a, request, { rating: 3 }), give(b, request, { rating: 2 })])
    assert.ok(results.every((r) => r.status === 201))
    assert.equal((await seen(a, request)).received.rating, 2)
    assert.equal((await seen(b, request)).received.rating, 3)
  })

  it('reveals one-sided feedback when the window ends, and then closes', async () => {
    const { a, b, request } = await done()
    await give(a, request, { rating: 2 })
    assert.equal((await seen(b, request)).received, null)
    await Feedback.updateOne({ sessionRequest: request._id }, { visibleAt: new Date(Date.now() - 1000) })
    await alter(request, { completedAt: new Date(Date.now() - FEEDBACK_RULES.windowMs - MINUTE) })
    assert.equal((await seen(b, request)).received.rating, 2)
    expectStatus(await give(b, request), 409, 'FEEDBACK_CLOSED')
  })
})

describe('ratings', () => {
  // Inserts revealed feedback directly, each tied to its own session
  async function rate(target, rating, visibleAt = new Date()) {
    const author = await createUser()
    const request = await createSession(author, target, { status: 'COMPLETED', completedAt: new Date() })
    await Feedback.create({ sessionRequest: request._id, author: author._id, recipient: target._id, rating, visibleAt })
  }
  const publicRating = (who, publicId) => call(who, 'GET', `/api/feedback/students/${publicId}/rating`)

  it('averages only revealed ratings', async () => {
    const target = await person()
    await rate(target, 5)
    await rate(target, 4)
    await rate(target, 4)
    await rate(target, 1, new Date(Date.now() + 24 * 60 * MINUTE))
    const mine = await received(target)
    assert.deepEqual(mine.summary, { average: 4.3, count: 3 })
    assert.equal(mine.results.length, 3)
    for (const item of mine.results) assert.deepEqual(Object.keys(item.from).sort(), ['admissionYear', 'branch', 'name', 'publicId'])
    const page = await received(target, '?limit=2&page=2')
    assert.deepEqual([page.results.length, page.pagination.totalPages], [1, 2])
    expectStatus(await call(target, 'GET', '/api/feedback/received?limit=500'), 400)
  })

  it('shows others only a combined figure, and only from 3 ratings', async () => {
    const [target, viewer] = await people(2)
    await rate(target, 5)
    await rate(target, 3)
    const few = expectStatus(await publicRating(viewer, target.id), 200)
    assert.deepEqual(few.body.rating, { average: null, count: null })
    await rate(target, 4)
    const enough = expectStatus(await publicRating(viewer, target.id), 200)
    assert.deepEqual(enough.body, { rating: { average: 4, count: 3 }, minimumRatings: FEEDBACK_RULES.minRatingsForPublicAverage })
    expectStatus(await publicRating(target, target.id), 200)
  })

  it('hides ratings of unavailable students', async () => {
    const viewer = await person()
    for (const target of [await createUser({ complete: false }), await createUser({ verified: false }), { id: 'abc' }]) {
      expectStatus(await publicRating(viewer, target.id), 404, 'STUDENT_NOT_FOUND')
    }
  })
})

describe('rewards and feedback privacy', () => {
  it('returns no emails, database IDs or internal fields', () => assertResponsesPrivate())
  it('writes no feedback text to application output', () => assertNotLogged('Very helpful'))
})
