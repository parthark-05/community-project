// Eligibility, passwordless registration and login, cookies and logout. These go
// through the real HTTP flow. Codes are captured in memory and never printed.
import '../helpers/testEnv.js' // must stay first
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { describe, it } from 'node:test'
import { OtpChallenge } from '../../src/models/OtpChallenge.js'
import { Session } from '../../src/models/Session.js'
import { User } from '../../src/models/User.js'
import { emailService } from '../../src/services/email.service.js'
import { checkEligibility } from '../../src/services/eligibility.service.js'
import { OTP_RULES, SESSION_IDLE_MS } from '../../src/utils/authRules.js'
import { assertNotLogged, call, countByStatus, createStudent, createUser, expectStatus, mailbox, MINUTE, remember, resetLimits, useTestApp } from '../helpers/harness.js'

useTestApp()

const secrets = [] // every code and token seen, checked against output at the end
const unknownEmail = () => `nobody${Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('')}22cs@rnsit.ac.in`

const requestOtp = (flow, collegeEmail) => call(null, 'POST', `/api/auth/${flow}/request-otp`, { body: { collegeEmail } })
const verifyOtp = (flow, collegeEmail, otp, who = null) => call(who, 'POST', `/api/auth/${flow}/verify-otp`, { body: { collegeEmail, otp } })
const me = (who) => call(who, 'GET', '/api/auth/me')

// Sending is not awaited by the app, so wait until the captured code has arrived
async function codeFor(email) {
  for (let i = 0; i < 100 && !mailbox.has(email); i++) await new Promise((resolve) => setImmediate(resolve))
  const code = mailbox.get(email)
  assert.ok(code, 'no code was sent')
  secrets.push(code)
  return code
}
async function newCode(flow, email) {
  mailbox.delete(email)
  expectStatus(await requestOtp(flow, email), 200, 'OTP_REQUESTED')
  return codeFor(email)
}
const wrongCode = (code) => String((Number(code) + 1) % 10 ** OTP_RULES.digits).padStart(OTP_RULES.digits, '0')
const ageChallenges = (changes) => OtpChallenge.updateMany({}, changes)
const allowResend = () => ageChallenges({ lastSentAt: new Date(Date.now() - 2 * MINUTE) })

async function register() {
  const student = await createStudent()
  const email = student.collegeEmail
  const r = expectStatus(await verifyOtp('register', email, await newCode('register', email)), 201)
  const user = await User.findOne({ collegeEmail: email })
  remember(user)
  secrets.push(r.cookie.split('=')[1])
  return { email, user, cookie: r.cookie, response: r }
}

describe('eligibility check', () => {
  const check = (body) => call(null, 'POST', '/api/auth/check-eligibility', { body })

  it('decides eligibility on the server', async () => {
    const student = await createStudent()
    const registered = await createUser()
    assert.equal(await checkEligibility(student.collegeEmail), 'ELIGIBLE')
    assert.equal(await checkEligibility(registered.email), 'ALREADY_REGISTERED')
    assert.equal(await checkEligibility(unknownEmail()), 'STUDENT_NOT_FOUND')
    assert.equal(await checkEligibility({ $ne: null }), 'INVALID_EMAIL')
  })

  it('gives the same slow answer for eligible, unknown and registered emails, creating nothing', async () => {
    const emails = [(await createStudent()).collegeEmail, unknownEmail(), (await createUser()).email]
    const users = await User.countDocuments()
    const answers = []
    for (const collegeEmail of emails) {
      const started = performance.now()
      answers.push(expectStatus(await check({ collegeEmail }), 200, 'REQUEST_RECEIVED').text)
      assert.ok(performance.now() - started >= 750, 'answered too quickly')
    }
    assert.equal(new Set(answers).size, 1)
    assert.equal(await User.countDocuments(), users)
  })

  it('refuses badly formed input', async () => {
    for (const body of [{}, { collegeEmail: 'a@gmail.com' }, { collegeEmail: { $ne: null } }, { collegeEmail: ['x22cs@rnsit.ac.in'] }]) {
      expectStatus(await check(body), 400, 'INVALID_EMAIL')
    }
  })

  it('is limited to 20 requests per address', async () => {
    const batch = await Promise.all(Array.from({ length: 20 }, () => check({})))
    assert.ok(batch.every((r) => r.status === 400))
    expectStatus(await check({}), 429, 'TOO_MANY_REQUESTS')
  })
})

describe('requesting codes', () => {
  it('answers identically whether or not a code is sent', async () => {
    const student = await createStudent()
    const registered = await createUser()
    const unverified = await createUser({ verified: false, complete: false })
    const cases = [['register', student.collegeEmail, true], ['register', unknownEmail(), false], ['register', registered.email, false], ['login', registered.email, true], ['login', unverified.email, false], ['login', unknownEmail(), false]]
    const answers = []
    for (const [flow, email, delivered] of cases) {
      mailbox.delete(email)
      answers.push(expectStatus(await requestOtp(flow, email), 200, 'OTP_REQUESTED').text)
      if (delivered) await codeFor(email)
      else assert.ok(!mailbox.has(email), `code sent unexpectedly (${flow})`)
    }
    assert.equal(new Set(answers).size, 1)
  })

  it('stores neither the email nor the code', async () => {
    const student = await createStudent()
    const code = await newCode('register', student.collegeEmail)
    const stored = JSON.stringify(await OtpChallenge.find().lean())
    assert.ok(!stored.includes(student.collegeEmail) && !stored.includes(`"${code}"`), 'plain value stored')
  })

  it('enforces a one-minute gap, for eligible and unknown emails alike', async () => {
    for (const email of [(await createStudent()).collegeEmail, unknownEmail()]) {
      expectStatus(await requestOtp('register', email), 200)
      const again = expectStatus(await requestOtp('register', email), 429, 'OTP_RESEND_LIMIT')
      assert.ok(Number(again.headers.get('retry-after')) > 0)
    }
  })

  it('allows at most 5 codes an hour per email', async () => {
    const email = (await createStudent()).collegeEmail
    await OtpChallenge.deleteMany({})
    for (let i = 0; i < OTP_RULES.maxSendsPerWindow; i++) {
      await newCode('register', email)
      await allowResend()
    }
    expectStatus(await requestOtp('register', email), 429, 'OTP_RESEND_LIMIT')
    await ageChallenges({ windowStartedAt: new Date(Date.now() - 61 * MINUTE) })
    expectStatus(await requestOtp('register', email), 200)
  })

  it('issues only one code for simultaneous requests', async () => {
    const email = (await createStudent()).collegeEmail
    const results = await Promise.all(Array.from({ length: 5 }, () => requestOtp('register', email)))
    assert.deepEqual(countByStatus(results), { 200: 1, 429: 4 })
  })

  it('says when email cannot be sent', async (t) => {
    t.mock.method(emailService, 'isConfigured', () => false)
    expectStatus(await requestOtp('login', unknownEmail()), 503, 'EMAIL_UNAVAILABLE')
  })

  it('refuses badly formed emails', async () => {
    expectStatus(await requestOtp('register', 'x@gmail.com'), 400, 'INVALID_EMAIL')
    expectStatus(await verifyOtp('login', { $ne: null }, '000000'), 400, 'INVALID_EMAIL')
  })

  it('limits each address to 30 code requests', async () => {
    const send = () => requestOtp('login', 'bad')
    assert.ok((await Promise.all(Array.from({ length: 30 }, send))).every((r) => r.status === 400))
    expectStatus(await requestOtp('register', 'bad'), 429, 'TOO_MANY_REQUESTS')
  })
})

describe('registration', () => {
  it('creates a verified account and signs in only after the correct code', async () => {
    const student = await createStudent()
    const email = student.collegeEmail
    const code = await newCode('register', email)
    assert.equal(await User.countDocuments({ collegeEmail: email }), 0)
    expectStatus(await verifyOtp('register', email, wrongCode(code)), 400, 'INVALID_OR_EXPIRED_CODE')
    const r = expectStatus(await verifyOtp('register', email, code), 201)
    assert.equal(r.body.user.profileCompleted, false)
    const user = await User.findOne({ collegeEmail: email })
    remember(user)
    assert.equal(user.isEmailVerified, true)
    expectStatus(await me(r), 200)
    expectStatus(await verifyOtp('register', email, code), 400, 'INVALID_OR_EXPIRED_CODE')
  })

  it('sets a protected cookie and stores only a hash of the token', async () => {
    const { response, cookie, user } = await register()
    assert.match(response.setCookie, /HttpOnly/i)
    assert.match(response.setCookie, /SameSite=Lax/i)
    assert.match(response.setCookie, /Path=\//)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const token = cookie.split('=')[1]
    const stored = await Session.findOne({ user: user._id }).lean()
    assert.ok(stored.tokenHash === createHash('sha256').update(token).digest('hex'), 'hash mismatch')
    assert.ok(!JSON.stringify(stored).includes(token), 'token stored')
    assert.ok(!response.text.includes(token), 'token in body')
  })

  it('refuses expired codes', async () => {
    const email = (await createStudent()).collegeEmail
    const code = await newCode('register', email)
    await ageChallenges({ expiresAt: new Date(Date.now() - 1000) })
    expectStatus(await verifyOtp('register', email, code), 400, 'INVALID_OR_EXPIRED_CODE')
  })

  it('allows only 5 guesses, even sent at once', async () => {
    const email = (await createStudent()).collegeEmail
    await OtpChallenge.deleteMany({})
    const code = await newCode('register', email)
    const guesses = await Promise.all(Array.from({ length: 12 }, () => verifyOtp('register', email, wrongCode(code))))
    assert.ok(guesses.every((r) => r.status === 400))
    assert.equal((await OtpChallenge.findOne()).attempts, OTP_RULES.maxAttempts)
    expectStatus(await verifyOtp('register', email, code), 400)
  })

  it('replaces an earlier code when a new one is requested', async () => {
    const email = (await createStudent()).collegeEmail
    const first = await newCode('register', email)
    await allowResend()
    const second = await newCode('register', email)
    if (first !== second) expectStatus(await verifyOtp('register', email, first), 400)
    expectStatus(await verifyOtp('register', email, second), 201)
  })

  it('creates one account when the same code is verified at once', async () => {
    const email = (await createStudent()).collegeEmail
    const code = await newCode('register', email)
    const results = await Promise.all(Array.from({ length: 4 }, () => verifyOtp('register', email, code)))
    assert.deepEqual(countByStatus(results), { 201: 1, 400: 3 })
    assert.equal(await User.countDocuments({ collegeEmail: email }), 1)
  })

  it('refuses malformed codes', async () => {
    for (const otp of [undefined, '12345', '1234567', 'abcdef', 123456, { $ne: null }]) {
      expectStatus(await verifyOtp('register', unknownEmail(), otp), 400, 'INVALID_OR_EXPIRED_CODE')
    }
  })

  it('limits each address to 60 verifications', async () => {
    const send = () => verifyOtp('login', 'bad', '000000')
    assert.ok((await Promise.all(Array.from({ length: 60 }, send))).every((r) => r.status === 400))
    expectStatus(await verifyOtp('register', 'bad', '000000'), 429, 'TOO_MANY_REQUESTS')
  })
})

describe('login, session and logout', () => {
  it('signs in an existing verified account with a login code only', async () => {
    const account = await createUser()
    const code = await newCode('login', account.email)
    expectStatus(await verifyOtp('register', account.email, code), 400)
    const r = expectStatus(await verifyOtp('login', account.email, code), 200)
    assert.equal(r.body.user.publicId, account.id)
    expectStatus(await me(r), 200)
  })

  it('does not accept a registration code for login', async () => {
    const email = (await createStudent()).collegeEmail
    const code = await newCode('register', email)
    expectStatus(await verifyOtp('login', email, code), 400)
  })

  it('issues a new token on each sign-in and ends the old one', async () => {
    const first = await register()
    await resetLimits()
    const code = await newCode('login', first.email)
    const second = expectStatus(await verifyOtp('login', first.email, code, first), 200)
    assert.ok(second.cookie !== first.cookie, 'token was reused')
    expectStatus(await me(first), 401)
    expectStatus(await me(second), 200)
  })

  it('refuses missing, invented and altered cookies', async () => {
    const { cookie } = await register()
    for (const bad of [null, { cookie: 'kalasetu_session=abc' }, { cookie: `kalasetu_session=${'A'.repeat(43)}` }, { cookie: `${cookie.slice(0, -2)}__` }]) {
      expectStatus(await me(bad), 401, 'UNAUTHENTICATED')
    }
  })

  it('ends after 7 days without activity, and activity extends it', async () => {
    const account = await register()
    await Session.updateMany({ user: account.user._id }, { expiresAt: new Date(Date.now() + MINUTE) })
    expectStatus(await me(account), 200)
    const extended = (await Session.findOne({ user: account.user._id })).expiresAt - Date.now()
    assert.ok(Math.abs(extended - SESSION_IDLE_MS) < MINUTE)
    await Session.updateMany({ user: account.user._id }, { expiresAt: new Date(Date.now() - 1000) })
    const r = expectStatus(await me(account), 401)
    assert.match(r.setCookie, /Expires=Thu, 01 Jan 1970/)
  })

  it('ends the session if the account is no longer verified', async () => {
    const account = await register()
    await User.updateOne({ _id: account.user._id }, { isEmailVerified: false })
    expectStatus(await me(account), 401)
    assert.equal(await Session.countDocuments({ user: account.user._id }), 0)
  })

  it('logs out, and logging out again is harmless', async () => {
    const account = await register()
    expectStatus(await call(account, 'POST', '/api/auth/logout'), 204)
    expectStatus(await me(account), 401)
    assert.equal(await Session.countDocuments({ user: account.user._id }), 0)
    expectStatus(await call(account, 'POST', '/api/auth/logout'), 204)
    expectStatus(await call(null, 'POST', '/api/auth/logout'), 204)
  })

  it('refuses sign-in changes started by another website', async () => {
    expectStatus(await call(null, 'POST', '/api/auth/logout', { headers: { origin: 'https://evil.example' } }), 403, 'ORIGIN_NOT_ALLOWED')
  })

  it('never writes codes, tokens or emails to application output', () => {
    assert.ok(secrets.length > 5)
    assertNotLogged(...secrets)
  })
})
