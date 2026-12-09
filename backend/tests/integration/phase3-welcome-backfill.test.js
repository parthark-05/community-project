// The development tool that gives the one-time Welcome grant to accounts that missed it
import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { RewardBalance } from '../../src/models/RewardBalance.js'
import { RewardTransaction } from '../../src/models/RewardTransaction.js'
import { findMissingWelcomeGrants, grantMissingWelcomeRewards } from '../../src/services/welcomeBackfill.service.js'
import { call, createUser, expectStatus, signIn, skill, useTestApp } from '../helpers/harness.js'

useTestApp()

const profileBody = { name: 'Welcome Student', bio: '', skillsToTeach: [skill('Guitar')], skillsToLearn: [skill('Pottery')], availability: ['Weekends'] }
const balanceOf = async (account) => {
  const stored = await RewardBalance.findOne({ user: account._id }).lean()
  return { credits: stored?.credits ?? 0, xp: stored?.xp ?? 0 }
}

describe('welcome grant backfill', () => {
  it('lists only completed profiles without the grant, and a dry run changes nothing', async () => {
    const missing = await createUser() // completed without the grant, like a seeded account
    const incomplete = await createUser({ complete: false })
    const granted = await signIn(await createUser({ complete: false }))
    expectStatus(await call(granted, 'POST', '/api/profile', { body: profileBody }), 201)

    const found = (await findMissingWelcomeGrants()).map((user) => user.collegeEmail)
    assert.ok(found.includes(missing.email))
    assert.ok(!found.includes(incomplete.email))
    assert.ok(!found.includes(granted.email))

    const dry = await grantMissingWelcomeRewards({ emails: [missing.email] })
    assert.equal(dry.dryRun, true)
    assert.deepEqual(dry.candidates, [missing.email])
    assert.deepEqual(await balanceOf(missing), { credits: 0, xp: 0 })
    assert.equal(await RewardTransaction.countDocuments({ user: missing._id }), 0)
  })

  it('grants 10 credits and 15 XP on top of an existing balance, with matching history', async () => {
    const account = await createUser()
    await RewardBalance.create({ user: account._id, credits: 0, xp: 75 }) // earned from a session earlier
    const result = await grantMissingWelcomeRewards({ emails: [account.email], apply: true })
    assert.equal(result.granted, 1)
    assert.deepEqual(await balanceOf(account), { credits: 10, xp: 90 })

    const entries = await RewardTransaction.find({ user: account._id }).lean()
    assert.deepEqual(entries.map((entry) => [entry.kind, entry.reason, entry.amount, entry.balanceAfter]).sort(), [
      ['CREDIT', 'PROFILE_SETUP', 10, 10],
      ['XP', 'PROFILE_SETUP', 15, 90],
    ])
  })

  it('only touches the accounts asked for, and never grants anyone twice', async () => {
    const [first, second] = [await createUser(), await createUser()]
    await grantMissingWelcomeRewards({ emails: [first.email], apply: true })
    assert.deepEqual(await balanceOf(second), { credits: 0, xp: 0 })

    const again = await grantMissingWelcomeRewards({ emails: [first.email, second.email], apply: true })
    assert.equal(again.granted, 1) // only the second account
    assert.deepEqual(await balanceOf(first), { credits: 10, xp: 15 })
    assert.deepEqual(await balanceOf(second), { credits: 10, xp: 15 })

    const last = await grantMissingWelcomeRewards({ emails: [first.email, second.email], apply: true })
    assert.deepEqual([last.granted, last.candidates.length], [0, 0])
    assert.deepEqual(await balanceOf(first), { credits: 10, xp: 15 })
  })
})
