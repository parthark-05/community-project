import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { env } from '../../src/config/env.js'
import { findDevUser } from '../../src/middleware/devAuth.js'
import { Feedback } from '../../src/models/Feedback.js'
import { OtpChallenge } from '../../src/models/OtpChallenge.js'
import { RewardTransaction } from '../../src/models/RewardTransaction.js'
import { Session } from '../../src/models/Session.js'
import { SessionRequest } from '../../src/models/SessionRequest.js'
import { User } from '../../src/models/User.js'
import { call, createUser, expectStatus, logs, mailbox, originalSendCode, person, useTestApp } from '../helpers/harness.js'
import { assertIsolated, TEST_DB_PATTERN } from '../helpers/testDatabase.js'

useTestApp()

describe('test isolation', () => {
  it('runs against a temporary database only', () => {
    assert.match(mongoose.connection.db.databaseName, TEST_DB_PATTERN)
    assert.doesNotThrow(assertIsolated)
  })
})

describe('database indexes that enforce rules', () => {
  const find = async (model, keys) => (await model.collection.indexes()).find((i) => Object.keys(i.key).join() === keys)

  it('has the unique indexes', async () => {
    for (const [model, keys] of [[User, 'publicId'], [User, 'collegeEmail'], [User, 'student'], [Session, 'tokenHash'], [OtpChallenge, 'key'], [SessionRequest, 'activeKey'], [RewardTransaction, 'user,sessionRequest,kind,reason'], [Feedback, 'sessionRequest,author']]) {
      assert.equal((await find(model, keys))?.unique, true, `${model.modelName} ${keys}`)
    }
  })

  it('has the automatic expiry indexes', async () => {
    for (const [model, key] of [[Session, 'expiresAt'], [OtpChallenge, 'purgeAt']]) {
      assert.equal((await find(model, key))?.expireAfterSeconds, 0, model.modelName)
    }
  })
})

describe('health and general behaviour', () => {
  it('reports healthy', async () => {
    const r = expectStatus(await call(null, 'GET', '/api/health'), 200)
    assert.equal(r.body.database, 'connected')
  })

  it('reports 503 when the database does not answer', async (t) => {
    t.mock.method(mongoose.connection.db.constructor.prototype, 'admin', () => {
      throw new Error('unavailable')
    })
    const r = expectStatus(await call(null, 'GET', '/api/health'), 503)
    assert.equal(r.body.database, 'disconnected')
  })

  it('answers unknown routes with 404', async () => {
    expectStatus(await call(null, 'GET', '/api/nothing'), 404)
  })

  it('sends security headers and allows only the configured frontend', async () => {
    const r = await call(null, 'GET', '/api/health', { headers: { origin: 'https://evil.example' } })
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(r.headers.get('x-powered-by'), null)
    assert.equal(r.headers.get('access-control-allow-origin'), env.clientOrigin)
    assert.equal(r.headers.get('access-control-allow-credentials'), 'true')
  })

  it('refuses changes started by another website', async () => {
    const me = await person()
    expectStatus(await call(me, 'PATCH', '/api/profile', { body: { bio: 'x' }, headers: { origin: 'https://evil.example' } }), 403, 'ORIGIN_NOT_ALLOWED')
    expectStatus(await call(me, 'PATCH', '/api/profile', { body: { bio: 'x' }, headers: { origin: env.clientOrigin } }), 200)
  })

  it('refuses malformed and oversized bodies without echoing them', async () => {
    const me = await person()
    const broken = expectStatus(await call(me, 'PATCH', '/api/profile', { body: '{"bio": "secret-marker' }), 400)
    assert.ok(!broken.text.includes('secret-marker'))
    expectStatus(await call(me, 'PATCH', '/api/profile', { body: { bio: 'x'.repeat(120000) } }), 413)
  })

  it('hides details of unexpected errors from callers and logs', async (t) => {
    const me = await person()
    t.mock.method(User.prototype, 'save', async () => {
      throw new Error('private-detail-marker someone@example.com')
    })
    const r = expectStatus(await call(me, 'PATCH', '/api/profile', { body: { bio: 'changed' } }), 500)
    assert.deepEqual(r.body, { error: 'Something went wrong' })
    const output = logs.join('\n')
    assert.ok(output.includes('Unexpected error: Error on PATCH /'))
    assert.ok(!output.includes('private-detail-marker') && !output.includes('someone@example.com'))
  })
})

describe('development login (X-Dev-User-Id)', () => {
  const header = (account) => ({ 'x-dev-user-id': String(account._id) })

  it('is ignored while switched off', async () => {
    const account = await createUser()
    expectStatus(await call(null, 'GET', '/api/profile', { headers: header(account) }), 401, 'UNAUTHENTICATED')
  })

  it('works when switched on, only for a valid existing user ID', async () => {
    const account = await createUser()
    env.devAuthEnabled = true
    expectStatus(await call(null, 'GET', '/api/profile', { headers: header(account) }), 200)
    for (const id of ['abc', '0'.repeat(24), account.id, account.email]) {
      expectStatus(await call(null, 'GET', '/api/profile', { headers: { 'x-dev-user-id': id } }), 401)
    }
  })

  it('never replaces an invalid session cookie', async () => {
    const account = await createUser()
    env.devAuthEnabled = true
    expectStatus(await call({ cookie: 'kalasetu_session=nonsense' }, 'GET', '/api/profile', { headers: header(account) }), 401)
  })

  it('refuses requests from other computers', async () => {
    const account = await createUser()
    env.devAuthEnabled = true
    const from = (remoteAddress) => findDevUser({ socket: { remoteAddress }, get: () => String(account._id) })
    assert.equal(await from('192.168.1.20'), null)
    assert.ok(await from('127.0.0.1'))
  })

  it('does not give an unverified user access to session features', async () => {
    const account = await createUser({ verified: false })
    env.devAuthEnabled = true
    for (const path of ['/api/sessions/upcoming', '/api/rewards/balance', '/api/feedback/received']) {
      expectStatus(await call(null, 'GET', path, { headers: header(account) }), 403, 'EMAIL_NOT_VERIFIED')
    }
  })
})

describe('email service', () => {
  it('masks the address in development console mode', async () => {
    const before = logs.length
    await originalSendCode('someperson22cs@rnsit.ac.in', '000000')
    const line = logs.slice(before).join('\n')
    assert.ok(line.includes('s***@rnsit.ac.in'))
    assert.ok(!line.includes('someperson22cs'))
    logs.splice(before) // remove the placeholder line again
    assert.equal(mailbox.size, 0)
  })
})
