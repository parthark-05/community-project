// Startup safety checks, each run in a fresh Node process with its own environment.
// No database and no .env needed.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const backend = fileURLToPath(new URL('../../', import.meta.url))

const safe = {
  MONGODB_URI: 'mongodb://127.0.0.1:1/never-used',
  CLIENT_ORIGIN: 'http://localhost:5173',
  RENDER_EXTERNAL_URL: '',
  OTP_SECRET: 'x'.repeat(40),
  NODE_ENV: 'development',
  ENABLE_DEV_AUTH: '',
  PORT: '',
  TRUST_PROXY_HOPS: '',
  EMAIL_TRANSPORT: '',
  SMTP_HOST: '',
  SMTP_PORT: '',
  SMTP_SECURE: '',
  SMTP_USER: '',
  SMTP_PASS: '',
  EMAIL_FROM: '',
}

function run(code, overrides = {}) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: backend,
    env: { ...process.env, ...safe, ...overrides },
    encoding: 'utf8',
    timeout: 30000,
  })
  return { ok: result.status === 0, out: result.stdout.trim(), err: result.stderr }
}

const readEnv = (expression, overrides) =>
  run(`const { env } = await import('./src/config/env.js'); console.log(JSON.stringify(${expression}))`, overrides)

const failsWith = (overrides, pattern) => {
  const result = readEnv('1', overrides)
  assert.equal(result.ok, false, 'startup should have been refused')
  assert.match(result.err, pattern)
}

describe('startup checks', () => {
  it('refuses the development login in production', () => {
    failsWith({ NODE_ENV: 'production', ENABLE_DEV_AUTH: 'true' }, /ENABLE_DEV_AUTH must not be true/)
    failsWith({ NODE_ENV: 'Production', ENABLE_DEV_AUTH: 'true' }, /ENABLE_DEV_AUTH must not be true/)
  })

  it('needs both settings for the development login', () => {
    const enabled = (overrides) => readEnv('env.devAuthEnabled', overrides).out
    assert.equal(enabled({ ENABLE_DEV_AUTH: 'true' }), 'true')
    assert.equal(enabled({ ENABLE_DEV_AUTH: 'true', NODE_ENV: '' }), 'false')
    assert.equal(enabled({ ENABLE_DEV_AUTH: 'true', NODE_ENV: 'dev' }), 'false')
    assert.equal(enabled({ ENABLE_DEV_AUTH: 'yes' }), 'false')
  })

  it('requires a long enough OTP secret and the other required settings', () => {
    failsWith({ OTP_SECRET: '' }, /OTP_SECRET/)
    failsWith({ OTP_SECRET: 'short' }, /at least 32/)
    failsWith({ MONGODB_URI: '' }, /MONGODB_URI/)
    failsWith({ CLIENT_ORIGIN: '' }, /CLIENT_ORIGIN/)
    failsWith({ PORT: '70000' }, /PORT/)
    failsWith({ TRUST_PROXY_HOPS: '9' }, /TRUST_PROXY_HOPS/)
  })

  it('uses the Render address when CLIENT_ORIGIN is not set, and CLIENT_ORIGIN wins when it is', () => {
    const origin = (overrides) => readEnv('env.clientOrigin', overrides)
    const fromRender = origin({ CLIENT_ORIGIN: '', RENDER_EXTERNAL_URL: 'https://kalasetu.onrender.com/' })
    assert.equal(fromRender.out, '"https://kalasetu.onrender.com"')
    const explicit = origin({ CLIENT_ORIGIN: 'https://kalasetu.example.in', RENDER_EXTERNAL_URL: 'https://kalasetu.onrender.com' })
    assert.equal(explicit.out, '"https://kalasetu.example.in"')
    failsWith({ CLIENT_ORIGIN: '', RENDER_EXTERNAL_URL: '' }, /CLIENT_ORIGIN/)
  })

  it('rejects a badly formed DNS server list', () => {
    const result = run(`const { configureDns } = await import('./src/config/dns.js'); configureDns(['not-an-address'])`)
    assert.equal(result.ok, false)
    assert.match(result.err, /DNS_SERVERS/)
  })
})

describe('session cookie settings', () => {
  const cookie = (overrides) => {
    const result = run(
      `const s = await import('./src/services/session.service.js');
       s.clearSessionCookie({ clearCookie: (name, options) => console.log(JSON.stringify({ name, options })) })`,
      overrides,
    )
    return JSON.parse(result.out)
  }

  it('is secure and host-bound outside development', () => {
    for (const NODE_ENV of ['production', '']) {
      const { name, options } = cookie({ NODE_ENV })
      assert.equal(name, '__Host-kalasetu_session')
      assert.deepEqual(options, { httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
    }
  })

  it('allows plain HTTP only in development', () => {
    const { name, options } = cookie({ NODE_ENV: 'development' })
    assert.equal(name, 'kalasetu_session')
    assert.equal(options.secure, false)
    assert.equal(options.httpOnly, true)
  })
})

describe('email configuration', () => {
  const email = (overrides) => JSON.parse(readEnv('env.email', overrides).out)

  it('reports missing SMTP settings by name', () => {
    const { problems } = email({})
    for (const name of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM']) assert.ok(problems.some((p) => p.includes(name)), name)
  })

  it('allows console codes only in development', () => {
    assert.deepEqual(email({ EMAIL_TRANSPORT: 'console' }).problems, [])
    assert.equal(email({ EMAIL_TRANSPORT: 'console', NODE_ENV: 'production' }).problems.length, 1)
    assert.equal(email({ EMAIL_TRANSPORT: 'pigeon' }).problems.length, 1)
  })

  it('requires encryption on the mail connection', () => {
    const complete = { SMTP_HOST: 'mail.invalid', SMTP_USER: 'u', SMTP_PASS: 'p', EMAIL_FROM: 'f@mail.invalid' }
    assert.equal(email(complete).smtp.requireTLS, true)
    assert.equal(email({ ...complete, SMTP_PORT: '465' }).smtp.secure, true)
    assert.equal(email({ ...complete, SMTP_PORT: 'abc' }).problems.length, 1)
  })
})
