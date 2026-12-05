import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { SCORING } from '../../src/services/matching.service.js'
import { assertResponsesPrivate, call, createUser, expectStatus, person, resetLimits, signIn, skill, useTestApp } from '../helpers/harness.js'

useTestApp()

// A fixed set of fictional students shared by the tests below. Nothing here changes it.
let me
const names = (response) => response.body.results.map((r) => r.name)
const search = async (query = '') => expectStatus(await call(me, 'GET', `/api/discovery${query}`), 200)

before(async () => {
  me = await signIn(await createUser({ name: 'Me Myself', skillsToTeach: [skill('Python', 'Advanced')], skillsToLearn: [skill('Guitar', 'Beginner')], availability: ['Weekends'] }))
  await createUser({ name: 'Asha', skillsToTeach: [skill('Guitar', 'Advanced')], skillsToLearn: [skill('Python', 'Beginner')], availability: ['Weekends'] })
  await createUser({ name: 'Bala', skillsToTeach: [skill('Acoustic Guitar', 'Beginner')], skillsToLearn: [skill('Chess', 'Beginner')], availability: ['Weekday mornings'] })
  await createUser({ name: 'Chitra', skillsToTeach: [skill('Pottery', 'Advanced'), skill('C++ (basics)', 'Beginner')], skillsToLearn: [skill('Python', 'Intermediate')], availability: ['Flexible'] })
  await createUser({ name: 'Dinesh', skillsToTeach: [skill('JavaScript')], skillsToLearn: [skill('Cooking')], availability: ['Weekday evenings'] })
  await createUser({ name: 'Hidden Unverified', verified: false, skillsToTeach: [skill('Guitar')], skillsToLearn: [skill('Python')] })
  await createUser({ complete: false, name: 'Hidden Incomplete', skillsToTeach: [skill('Guitar')] })
})

describe('discovery', () => {
  it('requires sign-in', async () => {
    expectStatus(await call(null, 'GET', '/api/discovery'), 401)
    expectStatus(await call(null, 'GET', '/api/discovery/recommendations'), 401)
  })

  it('lists only other verified, completed profiles, by name', async () => {
    assert.deepEqual(names(await search()), ['Asha', 'Bala', 'Chitra', 'Dinesh'])
  })

  it('returns only public fields', async () => {
    for (const result of (await search()).body.results) {
      assert.deepEqual(Object.keys(result).sort(), ['admissionYear', 'availability', 'bio', 'branch', 'name', 'publicId', 'skillsToLearn', 'skillsToTeach'])
    }
  })

  it('searches names and skills, ignoring capitals', async () => {
    assert.deepEqual(names(await search('?search=chit')), ['Chitra'])
    assert.deepEqual(names(await search('?search=GUITAR')), ['Asha', 'Bala'])
    assert.deepEqual(names(await search('?search=cooking')), ['Dinesh'])
  })

  it('treats search text literally, not as a pattern', async () => {
    assert.deepEqual(names(await search(`?search=${encodeURIComponent('C++ (')}`)), ['Chitra'])
    assert.deepEqual(names(await search('?search=.*')), [])
  })

  it('filters by what students teach and learn', async () => {
    assert.deepEqual(names(await search('?teaches=guitar')), ['Asha', 'Bala'])
    assert.deepEqual(names(await search('?learns=python')), ['Asha', 'Chitra'])
    assert.deepEqual(names(await search('?teaches=guitar&learns=python')), ['Asha'])
  })

  it('applies the level to the same skill', async () => {
    assert.deepEqual(names(await search('?teaches=guitar&level=beginner')), ['Bala'])
    assert.deepEqual(names(await search('?teaches=pottery&level=Beginner')), [])
    assert.deepEqual(names(await search('?learns=python&level=Intermediate')), ['Chitra'])
    assert.deepEqual(names(await search('?level=Advanced')), ['Asha', 'Chitra'])
  })

  it('filters by availability and combines filters', async () => {
    assert.deepEqual(names(await search('?availability=weekends')), ['Asha'])
    assert.deepEqual(names(await search('?availability=Flexible&learns=python')), ['Chitra'])
  })

  it('pages through results without repeats', async () => {
    const pages = [await search('?limit=3&page=1'), await search('?limit=3&page=2')]
    assert.deepEqual(pages.flatMap(names), ['Asha', 'Bala', 'Chitra', 'Dinesh'])
    assert.deepEqual(pages[1].body.pagination, { page: 2, limit: 3, total: 4, totalPages: 2 })
    assert.deepEqual(names(await search('?page=9')), [])
  })

  it('refuses invalid parameters', async () => {
    for (const query of ['?page=0', '?limit=51', '?level=Expert', '?availability=Never', '?unknown=1', '?teaches[$ne]=x', '?search=a&search=b', `?search=${'x'.repeat(51)}`]) {
      expectStatus(await call(me, 'GET', `/api/discovery${query}`), 400, 'VALIDATION_ERROR')
    }
  })
})

describe('recommendations', () => {
  const recommend = async (who = me, query = '') => expectStatus(await call(who, 'GET', `/api/discovery/recommendations${query}`), 200)

  it('ranks by complementary skills using the scoring rules', async () => {
    const { results } = (await recommend()).body
    const scores = Object.fromEntries(results.map((r) => [r.profile.name, r.score]))
    assert.deepEqual(results.map((r) => r.profile.name), ['Asha', 'Bala', 'Chitra'])
    assert.equal(scores.Asha, SCORING.teachExact + SCORING.learnExact + SCORING.mutualBonus + SCORING.availabilityBonus)
    assert.equal(scores.Bala, SCORING.teachRelated)
    assert.equal(scores.Chitra, SCORING.learnExact + SCORING.availabilityBonus)
  })

  it('explains each match', async () => {
    const [first, second] = (await recommend()).body.results
    assert.equal(first.mutual, true)
    assert.match(first.explanation, /Can teach what you want to learn: Guitar\./)
    assert.match(first.explanation, /You can learn from each other\./)
    assert.equal(second.mutual, false)
  })

  it('matches whole words only, and caps how many skills count', async () => {
    const seeker = await person({ skillsToTeach: [skill('Knitting')], skillsToLearn: [skill('Java'), skill('Zeta one'), skill('Zeta two'), skill('Zeta three'), skill('Zeta four')], availability: ['Weekends'] })
    await createUser({ name: 'Zed', availability: ['Weekday mornings'], skillsToTeach: ['one', 'two', 'three', 'four'].map((n) => skill(`Zeta ${n}`)), skillsToLearn: [skill('Sculpture')] })
    const { results } = (await recommend(seeker)).body
    assert.ok(!results.some((r) => r.profile.name === 'Dinesh'), 'Java must not match JavaScript')
    assert.equal(results.find((r) => r.profile.name === 'Zed').score, SCORING.teachExact * SCORING.maxSkillsCounted)
  })

  it('treats unusual skill names as plain text', async () => {
    const odd = await person({ skillsToTeach: [skill('$name')], skillsToLearn: [skill('$$ROOT')] })
    assert.deepEqual((await recommend(odd)).body.results, [])
  })

  it('pages results and refuses filters', async () => {
    const page = (await recommend(me, '?limit=1&page=2')).body
    assert.equal(page.results.length, 1)
    assert.ok(page.pagination.total >= 3)
    expectStatus(await call(me, 'GET', '/api/discovery/recommendations?search=x'), 400, 'VALIDATION_ERROR')
  })

  it('needs a completed profile', async () => {
    const incomplete = await person({ complete: false })
    expectStatus(await call(incomplete, 'GET', '/api/discovery/recommendations'), 409, 'PROFILE_NOT_COMPLETED')
  })
})

describe('discovery privacy and limits', () => {
  it('never exposes emails or database IDs', () => assertResponsesPrivate())

  it('limits each signed-in user to 100 requests across both endpoints', async () => {
    const busy = await person()
    await resetLimits()
    const paths = Array.from({ length: 100 }, (_, i) => (i % 2 ? '/api/discovery' : '/api/discovery/recommendations'))
    for (let i = 0; i < paths.length; i += 20) {
      const batch = await Promise.all(paths.slice(i, i + 20).map((path) => call(busy, 'GET', path, { record: false })))
      assert.ok(batch.every((r) => r.status === 200))
    }
    expectStatus(await call(busy, 'GET', '/api/discovery'), 429, 'TOO_MANY_REQUESTS')
    expectStatus(await call(me, 'GET', '/api/discovery'), 200)
  })

  it('limits each address to 600 requests, before sign-in is checked', async () => {
    await resetLimits()
    for (let i = 0; i < 600; i += 50) {
      const batch = await Promise.all(Array.from({ length: 50 }, () => call(null, 'GET', '/api/discovery', { record: false })))
      assert.ok(batch.every((r) => r.status === 401))
    }
    expectStatus(await call(me, 'GET', '/api/discovery'), 429, 'TOO_MANY_REQUESTS')
  })
})
