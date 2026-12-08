import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { User } from '../../src/models/User.js'
import { RewardTransaction } from '../../src/models/RewardTransaction.js'
import { assertNotLogged, call, countByStatus, createUser, expectStatus, logs, person, signIn, skill, useTestApp } from '../helpers/harness.js'

useTestApp()

const profile = {
  name: 'New Person',
  bio: 'I like testing',
  skillsToTeach: [skill('Guitar', 'Advanced')],
  skillsToLearn: [skill('Pottery', 'Beginner')],
  availability: ['Weekends'],
}
const newcomer = async () => signIn(await createUser({ complete: false }))
const create = (who, body = profile) => call(who, 'POST', '/api/profile', { body })
const patch = (who, body) => call(who, 'PATCH', '/api/profile', { body })
const read = (who) => call(who, 'GET', '/api/profile')

describe('profile access', () => {
  it('requires sign-in for every method', async () => {
    for (const method of ['GET', 'POST', 'PATCH']) {
      expectStatus(await call(null, method, '/api/profile', method === 'GET' ? {} : { body: profile }), 401, 'UNAUTHENTICATED')
    }
  })

  it('shows an incomplete profile with college details', async () => {
    const me = await newcomer()
    const { body } = expectStatus(await read(me), 200)
    assert.equal(body.profile.profileCompleted, false)
    assert.equal(body.profile.publicId, me.id)
    assert.equal(body.profile.branch, 'CS')
    assert.equal(body.profile.admissionYear, 2022)
  })

  it('returns no database identifiers', async () => {
    const me = await person()
    const r = await read(me)
    assert.ok(!r.text.includes(String(me._id)) && !r.text.includes(String(me.user.student._id ?? me.user.student)))
    assert.ok(!/"_id"|seedSource/.test(r.text))
  })
})

describe('creating a profile', () => {
  it('refuses updates before the profile exists', async () => {
    expectStatus(await patch(await newcomer(), { bio: 'x' }), 409, 'PROFILE_NOT_COMPLETED')
  })

  it('completes a profile and refuses a second creation', async () => {
    const me = await newcomer()
    const { body } = expectStatus(await create(me), 201)
    assert.equal(body.profile.profileCompleted, true)
    assert.equal(body.profile.name, 'New Person')
    expectStatus(await create(me), 409, 'PROFILE_EXISTS')
  })

  it('grants 10 Welcome Credits and 15 XP only once when the profile is completed', async () => {
    const me = await newcomer()
    expectStatus(await create(me), 201)
    const balance = expectStatus(await call(me, 'GET', '/api/rewards/balance'), 200).body.balance
    assert.deepEqual(balance, { credits: 10, xp: 15 })
    const grants = await RewardTransaction.find({ user: me._id }).lean()
    assert.deepEqual(grants.map(({ kind, reason, amount }) => ({ kind, reason, amount })).sort((a, b) => a.kind.localeCompare(b.kind)), [
      { kind: 'CREDIT', reason: 'PROFILE_SETUP', amount: 10 },
      { kind: 'XP', reason: 'PROFILE_SETUP', amount: 15 },
    ])
    expectStatus(await create(me), 409, 'PROFILE_EXISTS')
    assert.equal(await RewardTransaction.countDocuments({ user: me._id }), 2)
  })

  it('lists the fields that are wrong or missing', async () => {
    const r = expectStatus(await create(await newcomer(), { name: 'x' }), 400, 'VALIDATION_ERROR')
    const fields = r.body.errors.map((e) => e.field)
    for (const field of ['name', 'skillsToTeach', 'skillsToLearn', 'availability']) assert.ok(fields.includes(field), field)
  })

  it('refuses attempts to set protected fields, and changes nothing', async () => {
    const me = await newcomer()
    const other = await createUser()
    for (const extra of [{ collegeEmail: other.email }, { student: String(other.student._id) }, { isEmailVerified: false }, { profileCompleted: false }, { publicId: other.id }]) {
      expectStatus(await create(me, { ...profile, ...extra }), 400, 'VALIDATION_ERROR')
    }
    const saved = await User.findById(me._id).lean()
    assert.equal(saved.profileCompleted, false)
    assert.ok(saved.publicId === me.id && saved.collegeEmail === me.email, 'protected fields changed')
  })

})

describe('updating a profile', () => {
  it('changes only the fields sent', async () => {
    const me = await newcomer()
    await create(me)
    const { body } = expectStatus(await patch(me, { bio: '  Updated  ' }), 200)
    assert.equal(body.profile.bio, 'Updated')
    assert.equal(body.profile.name, 'New Person')
    assert.equal(body.profile.skillsToTeach.length, 1)
  })

  it('allows clearing the optional bio but not required lists', async () => {
    const me = await person()
    expectStatus(await patch(me, { bio: '' }), 200)
    for (const field of ['skillsToTeach', 'skillsToLearn', 'availability']) {
      expectStatus(await patch(me, { [field]: [] }), 400, 'VALIDATION_ERROR')
    }
    expectStatus(await patch(me, {}), 400, 'VALIDATION_ERROR')
  })

  it('replaces lists and normalises availability', async () => {
    const me = await person()
    const { body } = expectStatus(await patch(me, { availability: ['weekday MORNINGS'], skillsToTeach: [skill('Chess'), skill('Go')] }), 200)
    assert.deepEqual(body.profile.availability, ['Weekday mornings'])
    assert.deepEqual(body.profile.skillsToTeach.map((s) => s.skillName), ['Chess', 'Go'])
  })

  it('affects only the signed-in user', async () => {
    const [me, other] = [await person(), await person()]
    await patch(me, { name: 'Changed Name' })
    assert.notEqual((await User.findById(other._id)).name, 'Changed Name')
  })

  it('still allows edits to a profile saved under older rules', async () => {
    const me = await person()
    await User.collection.updateOne({ _id: me._id }, { $set: { availability: ['An old option'] } })
    expectStatus(await patch(me, { bio: 'still editable' }), 200)
  })

  it('does not write personal data to application output', () => assertNotLogged('I like testing'))
})

// Makes the next `count` saves wait for each other, so every request has read the
// profile before any of them writes it. This forces the conflict every time.
function holdSaves(t, count) {
  const save = User.prototype.save
  let arrived = 0
  let release
  const everyoneArrived = new Promise((resolve) => (release = resolve))
  t.mock.method(User.prototype, 'save', async function (...args) {
    if (++arrived === count) release()
    await everyoneArrived
    return save.apply(this, args)
  })
}

const FIELDS = ['name', 'bio', 'skillsToTeach', 'skillsToLearn', 'availability']
const editable = (saved) => JSON.parse(JSON.stringify(Object.fromEntries(FIELDS.map((field) => [field, saved[field]]))))
const stored = async (who) => editable(await User.findById(who._id).lean())

// A whole profile in which every value carries the same label, so mixing would show
const labelled = (label, availability) => ({
  name: `Writer ${label}`,
  bio: `bio ${label}`,
  skillsToTeach: [1, 2, 3].map((n) => skill(`Teach ${label}${n}`)),
  skillsToLearn: [1, 2].map((n) => skill(`Learn ${label}${n}`)),
  availability: [availability],
})
const teachList = (label, length) => Array.from({ length }, (_, n) => skill(`List ${label}${n}`))

function assertSafeConflict(response, who) {
  expectStatus(response, 409, 'PROFILE_CONFLICT')
  assert.deepEqual(Object.keys(response.body).sort(), ['code', 'message'])
  assert.ok(!response.text.includes(String(who._id)), 'database ID in response')
  assert.ok(!/version|mongo|document|__v|E11000/i.test(response.text), 'internal detail in response')
}

const serverErrors = () => logs.filter((line) => line.startsWith('Unexpected error')).length

describe('simultaneous profile changes', () => {
  it('creates once; the other request gets 409 and changes nothing', async (t) => {
    const me = await newcomer()
    const bodies = [labelled('A', 'Weekends'), labelled('B', 'Flexible')]
    const errorsBefore = serverErrors()
    holdSaves(t, 2)
    const results = await Promise.all(bodies.map((body) => create(me, body)))
    t.mock.restoreAll()

    assert.deepEqual(countByStatus(results), { 201: 1, 409: 1 })
    const winner = results.findIndex((r) => r.status === 201)
    const loser = results[1 - winner]
    assert.ok(['PROFILE_CONFLICT', 'PROFILE_EXISTS'].includes(loser.body.code))
    assert.ok(!loser.text.includes(String(me._id)))
    assert.ok(!/version|mongo|document|__v|E11000/i.test(loser.text))
    assert.deepEqual(await stored(me), bodies[winner])
    assert.equal(serverErrors(), errorsBefore)
    expectStatus(await create(me, bodies[1 - winner]), 409, 'PROFILE_EXISTS')
  })

  it('never answers a burst of creations with a server error', async () => {
    const me = await newcomer()
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => create(me, labelled(String(i), 'Weekends'))))
    assert.deepEqual(countByStatus(results), { 201: 1, 409: 7 })
    for (const r of results.filter((r) => r.status === 409)) assert.ok(['PROFILE_CONFLICT', 'PROFILE_EXISTS'].includes(r.body.code))
    const winner = results.findIndex((r) => r.status === 201)
    assert.deepEqual(await stored(me), labelled(String(winner), 'Weekends'))
  })

  for (const field of ['skillsToTeach', 'skillsToLearn']) {
    it(`replaces ${field} with one request's whole list; the other gets 409`, async (t) => {
      const me = await person()
      const lists = [teachList('A', 5), teachList('B', 2)]
      const before = await stored(me)
      holdSaves(t, 2)
      const results = await Promise.all(lists.map((list) => patch(me, { [field]: list })))
      t.mock.restoreAll()

      assert.deepEqual(countByStatus(results), { 200: 1, 409: 1 })
      const winner = results.findIndex((r) => r.status === 200)
      assertSafeConflict(results[1 - winner], me)
      assert.deepEqual(await stored(me), { ...before, [field]: lists[winner] })
    })
  }

  it('applies none of a losing change, even to other fields', async (t) => {
    const me = await person()
    const changes = [
      { name: 'First Writer', skillsToTeach: teachList('A', 3) },
      { bio: 'second writer', skillsToLearn: teachList('B', 3) },
    ]
    const before = await stored(me)
    holdSaves(t, 2)
    const results = await Promise.all(changes.map((body) => patch(me, body)))
    t.mock.restoreAll()

    assert.deepEqual(countByStatus(results), { 200: 1, 409: 1 })
    const winner = results.findIndex((r) => r.status === 200)
    assert.deepEqual(await stored(me), { ...before, ...changes[winner] })

    // Sending the losing change again then succeeds, keeping both
    expectStatus(await patch(me, changes[1 - winner]), 200)
    assert.deepEqual(await stored(me), { ...before, ...changes[0], ...changes[1] })
  })

  it('keeps a list whole through a burst of replacements', async () => {
    const me = await person()
    const lists = Array.from({ length: 8 }, (_, i) => teachList(String(i), i + 1))
    const results = await Promise.all(lists.map((list) => patch(me, { skillsToTeach: list })))
    assert.ok(results.every((r) => r.status === 200 || r.body.code === 'PROFILE_CONFLICT'), JSON.stringify(countByStatus(results)))
    const saved = JSON.stringify((await stored(me)).skillsToTeach)
    const accepted = lists.filter((_, i) => results[i].status === 200).map((list) => JSON.stringify(list))
    assert.ok(accepted.includes(saved), 'saved list is not exactly one accepted list')
  })

  it('still accepts simultaneous changes that replace no list', async (t) => {
    const me = await person()
    holdSaves(t, 2)
    const results = await Promise.all([patch(me, { name: 'Renamed Person' }), patch(me, { bio: 'new bio' })])
    t.mock.restoreAll()

    assert.deepEqual(countByStatus(results), { 200: 2 })
    const saved = await stored(me)
    assert.deepEqual([saved.name, saved.bio], ['Renamed Person', 'new bio'])
  })
})

describe('other errors while saving a profile', () => {
  const duplicate = (keyPattern) => Object.assign(new mongoose.mongo.MongoServerError({ message: 'E11000 private-detail' }), { code: 11000, keyPattern })
  const failSave = async (t, error) => {
    const me = await person()
    t.mock.method(User.prototype, 'save', async () => {
      throw error
    })
    return { me, response: await patch(me, { bio: 'x' }) }
  }

  it('treats a clash on an account index as a conflict', async (t) => {
    const { me, response } = await failSave(t, duplicate({ student: 1 }))
    assertSafeConflict(response, me)
    assert.ok(!response.text.includes('private-detail'))
  })

  const unrelated = {
    'a duplicate key on any other index': duplicate({ somethingElse: 1 }),
    'a duplicate key with no index named': duplicate(undefined),
    'another database error': Object.assign(new mongoose.mongo.MongoServerError({ message: 'private-detail' }), { code: 13 }),
    'a lost connection': new mongoose.mongo.MongoNetworkError('private-detail'),
    'any other error': new Error('private-detail'),
  }
  for (const [label, error] of Object.entries(unrelated)) {
    it(`keeps ${label} as a server error`, async (t) => {
      const { response } = await failSave(t, error)
      expectStatus(response, 500)
      assert.deepEqual(response.body, { error: 'Something went wrong' })
      assert.ok(!logs.join('\n').includes('private-detail'))
    })
  }
})
