// Shared setup for integration tests: a temporary database, the real app on a random
// local port, fictional accounts and a small HTTP client.
import './testEnv.js'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { after, before, beforeEach } from 'node:test'
import { inspect } from 'node:util'
import app from '../../src/app.js'
import { env } from '../../src/config/env.js'
import * as limiters from '../../src/middleware/rateLimiters.js'
import { SessionRequest } from '../../src/models/SessionRequest.js'
import { Student } from '../../src/models/Student.js'
import { User } from '../../src/models/User.js'
import { emailService } from '../../src/services/email.service.js'
import { startSession } from '../../src/services/session.service.js'
import { pairKey } from '../../src/services/sessionRequest.service.js'
import { toCampusDateTime } from '../../src/utils/sessionRules.js'
import { destroyTestDatabase, openTestDatabase } from './testDatabase.js'

// Application output is collected instead of printed, so tests can check it and
// nothing sensitive reaches the terminal
export const logs = []
for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
  console[method] = (...args) => logs.push(args.map((arg) => (typeof arg === 'string' ? arg : inspect(arg))).join(' '))
}

// Sign-in codes are captured here. They are never sent or printed.
export const mailbox = new Map()
export const originalSendCode = emailService.sendCode
emailService.sendCode = async (to, code) => {
  mailbox.set(to, code)
}

export const MINUTE = 60 * 1000
const IP = '127.0.0.1'
const userKeys = new Set()
const responses = []
const privateValues = new Set() // database IDs and emails that must not appear in responses
let baseUrl = ''
let server

export async function resetLimits() {
  const resets = []
  for (const [name, limiter] of Object.entries(limiters)) {
    if (!name.endsWith('Limiter')) continue
    for (const key of [IP, ...userKeys]) resets.push(limiter.resetKey(key))
  }
  await Promise.all(resets)
}

// Call once at the top of each integration test file
export function useTestApp() {
  before(async () => {
    await openTestDatabase()
    server = app.listen(0, IP)
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
    baseUrl = `http://${IP}:${server.address().port}`
  })
  // Runs whether the tests passed or failed
  after(async () => {
    server?.closeAllConnections()
    server?.close()
    await destroyTestDatabase()
  })
  beforeEach(async () => {
    env.devAuthEnabled = false
    await resetLimits()
  })
}

// who: anything with a `cookie`, or null for a signed-out caller
export async function call(who, method, path, { body, headers = {}, record = true } = {}) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      ...(who?.cookie ? { cookie: who.cookie } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  })
  const text = await response.text()
  // Sign-in and own-profile responses show the caller their own email, so they are
  // checked separately
  if (record && !path.startsWith('/api/auth') && !path.startsWith('/api/profile')) responses.push(text)
  let parsed = null
  try {
    parsed = JSON.parse(text)
  } catch {
    // not JSON
  }
  const setCookie = response.headers.get('set-cookie')
  return {
    status: response.status,
    body: parsed,
    text,
    headers: response.headers,
    setCookie,
    cookie: setCookie?.split(';')[0],
  }
}

// Failure messages contain only statuses and error codes, never response bodies,
// which could hold a session code
export function expectStatus(response, status, code) {
  const actual = `${response.status} ${response.body?.code ?? ''}`.trim()
  const problem = response.status !== status || (code !== undefined && response.body?.code !== code)
  if (problem) {
    // These lines are already stripped of personal data by errorHandlers.js
    const serverError = logs.findLast((line) => line.startsWith('Unexpected error'))
    assert.fail(`Expected ${status} ${code ?? ''}, got ${actual}${response.status >= 500 && serverError ? `\n${serverError}` : ''}`)
  }
  return response
}

export const countByStatus = (list) =>
  list.reduce((counts, response) => ({ ...counts, [response.status]: (counts[response.status] ?? 0) + 1 }), {})

// ---- Fictional records ----

const letters = (length = 8) => Array.from(randomBytes(length), (byte) => String.fromCharCode(97 + (byte % 26))).join('')
export const skill = (skillName, skillLevel = 'Intermediate') => ({ skillName, skillLevel })

export async function createStudent() {
  const id = letters()
  const student = await Student.create({
    name: `Test ${id}`,
    admissionYear: 2022,
    branch: 'CS',
    collegeEmail: `test${id}22cs@rnsit.ac.in`,
  })
  privateValues.add(String(student._id)).add(student.collegeEmail)
  return student
}

export function remember(user) {
  userKeys.add(String(user._id))
  privateValues.add(String(user._id)).add(user.collegeEmail)
}

export async function createUser({ complete = true, verified = true, ...fields } = {}) {
  const student = await createStudent()
  const profile = complete
    ? {
        name: `Person ${letters(5)}`,
        skillsToTeach: [skill('Origami')],
        skillsToLearn: [skill('Juggling')],
        availability: ['Flexible'],
        profileCompleted: true,
      }
    : {}
  const user = await User.create({
    student: student._id,
    collegeEmail: student.collegeEmail,
    isEmailVerified: verified,
    ...profile,
    ...fields,
  })
  remember(user)
  return { user, student, _id: user._id, id: user.publicId, email: user.collegeEmail }
}

// A real signed-in session made by the production code, without repeating the email
// code steps (those have their own tests)
export async function signIn(account) {
  let cookie
  await startSession({ cookies: {} }, { cookie: (name, value) => (cookie = `${name}=${value}`) }, account.user)
  return { ...account, cookie }
}

export const person = async (options) => signIn(await createUser(options))
export const people = (count, options) => Promise.all(Array.from({ length: count }, () => person(options)))

// Inserted directly, so tests can create situations the API would not (such as past times)
export async function createSession(requester, recipient, options = {}) {
  const { status = 'ACCEPTED', startsInMinutes = 2, duration = 60, attendance, lock = false, ...rest } = options
  const startsAt = new Date(Date.now() + startsInMinutes * MINUTE)
  const request = await SessionRequest.create({
    requester: requester._id,
    recipient: recipient._id,
    startsAt,
    durationMinutes: duration,
    endsAt: new Date(startsAt.getTime() + duration * MINUTE),
    location: 'Library',
    status,
    attendance,
    ...(lock ? { activeKey: pairKey(requester._id, recipient._id) } : {}),
    ...rest,
  })
  privateValues.add(String(request._id))
  return request
}

// Body for POST /api/sessions/requests
export function requestBody(recipient, overrides = {}, startsInMinutes = 24 * 60) {
  const { date, startTime } = toCampusDateTime(new Date(Date.now() + startsInMinutes * MINUTE))
  return { recipientPublicId: recipient.id, date, startTime, durationMinutes: 60, location: 'Library', ...overrides }
}

export const sessionUrl = (request, action = '') => `/api/sessions/requests/${request.publicId}${action && `/${action}`}`
export const reload = (request) => SessionRequest.findById(request._id).select('+attendance.codeHash').lean()
// Moves timestamps to simulate time passing
export const alter = (request, changes) => SessionRequest.collection.updateOne({ _id: request._id }, { $set: changes })

// Written out here, not imported, so a wrong value in the application would be caught
export const CAMPUS = Object.freeze({ latitude: 12.90111, longitude: 77.51806 })
export const kmNorth = (km) => ({ latitude: CAMPUS.latitude + km / 111.195, longitude: CAMPUS.longitude })

export async function verifySessionCode(request, shower, enterer) {
  const issued = expectStatus(await call(shower, 'POST', sessionUrl(request, 'code')), 201)
  expectStatus(await call(enterer, 'POST', sessionUrl(request, 'code/verify'), { body: { sessionCode: issued.body.sessionCode } }), 200)
}

export async function checkInBoth(request, a, b) {
  await verifySessionCode(request, a, b)
  expectStatus(await call(a, 'POST', sessionUrl(request, 'check-in'), { body: CAMPUS }), 200)
  expectStatus(await call(b, 'POST', sessionUrl(request, 'check-in'), { body: kmNorth(1) }), 200)
}

// Everything up to, but not including, completion
export async function attend(request, a, b) {
  await resetLimits()
  await checkInBoth(request, a, b)
  await alter(request, { 'attendance.checkedInAt': new Date(Date.now() - 45 * MINUTE) })
  expectStatus(await call(a, 'POST', sessionUrl(request, 'check-out'), { body: CAMPUS }), 200)
  expectStatus(await call(b, 'POST', sessionUrl(request, 'check-out'), { body: kmNorth(1) }), 200)
}

export async function completedSession(a, b) {
  const request = await createSession(a, b)
  await attend(request, a, b)
  expectStatus(await call(a, 'POST', sessionUrl(request, 'complete')), 200)
  return request
}

// ---- Privacy ----

// True if no response seen so far contains a database ID, an email or other internals
export function assertResponsesPrivate() {
  const everything = responses.join('\n')
  assert.ok(responses.length > 0, 'no responses were recorded')
  assert.ok(![...privateValues].some((value) => everything.includes(value)), 'a response contained a database ID or email')
  assert.ok(!/@rnsit\.ac\.in/i.test(everything), 'a response contained a college email')
  assert.ok(!/"_id"|codeHash|tokenHash|activeKey|seedSource/.test(everything), 'a response contained an internal field')
}

export function assertNotLogged(...secrets) {
  const output = logs.join('\n')
  assert.ok(!secrets.some((secret) => secret && output.includes(String(secret))), 'a secret value appeared in application output')
  assert.ok(!/@rnsit\.ac\.in/i.test(output), 'a college email appeared in application output')
}
