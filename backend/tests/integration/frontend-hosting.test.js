// The backend serving the built frontend, for hosting the whole site as one app
import '../helpers/testEnv.js' // must stay first
import '../helpers/servedFrontend.js' // must come before anything from src/
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { env } from '../../src/config/env.js'
import { call, expectStatus, useTestApp } from '../helpers/harness.js'

useTestApp()

const get = (path, options = {}) => call(null, options.method ?? 'GET', path, { record: false })
const csp = async () => (await get('/')).headers.get('content-security-policy')
const directive = (policy, name) => policy.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name} `)) ?? ''

describe('serving the built frontend', () => {
  it('is switched on by SERVE_FRONTEND and finds the build', () => {
    assert.equal(env.serveFrontend, true)
  })

  it('answers the home page and page addresses with index.html, never cached', async () => {
    for (const path of ['/', '/dashboard', '/explore/map', '/dashboard?tab=sessions']) {
      const response = expectStatus(await get(path), 200)
      assert.match(response.headers.get('content-type'), /text\/html/)
      assert.ok(response.text.includes('KalaSetu test page'))
      assert.equal(response.headers.get('cache-control'), 'no-cache')
    }
  })

  it('serves built files, with long caching only for hashed assets', async () => {
    const asset = expectStatus(await get('/assets/app-abc123.js'), 200)
    assert.match(asset.headers.get('cache-control'), /immutable/)
    assert.equal(asset.text, 'console.log("app")')
    const logo = expectStatus(await get('/kalasetu-mark.svg'), 200)
    assert.equal(logo.headers.get('cache-control'), 'no-cache')
  })

  it('never answers API paths, missing files or non-GET requests with the web page', async () => {
    const api = expectStatus(await get('/api/nothing'), 404)
    assert.ok(!api.text.includes('KalaSetu test page'))
    assert.equal(expectStatus(await get('/api/health'), 200).body.status ?? 'ok', 'ok')
    expectStatus(await get('/assets/missing.js'), 404)
    expectStatus(await get('/dashboard', { method: 'POST' }), 404)
  })

  it('does not expose files outside the build folder', async () => {
    const response = await get('/..%2f..%2fpackage.json')
    assert.notEqual(response.status, 200)
  })
})

describe('security headers for the real site', () => {
  it('allow exactly what the frontend loads: Google Fonts and the CARTO map', async () => {
    const policy = await csp()
    assert.match(directive(policy, 'style-src'), /https:\/\/fonts\.googleapis\.com/)
    assert.match(directive(policy, 'font-src'), /https:\/\/fonts\.gstatic\.com/)
    assert.match(directive(policy, 'img-src'), /https:\/\/\*\.cartocdn\.com/)
    assert.match(directive(policy, 'connect-src'), /https:\/\/\*\.cartocdn\.com/)
    assert.match(directive(policy, 'worker-src'), /blob:/)
  })

  it('keep scripts locked down and the API origin rules unchanged', async () => {
    const policy = await csp()
    const scripts = directive(policy, 'script-src')
    assert.equal(scripts, "script-src 'self'")
    assert.ok(!policy.includes("'unsafe-eval'"))
    assert.match(directive(policy, 'object-src'), /'none'/)
    assert.match(directive(policy, 'frame-ancestors'), /'self'/)
    const health = await get('/api/health')
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-powered-by'), null)
  })

  it('only force HTTPS upgrades in production, so http://localhost still works', async () => {
    assert.equal((await csp()).includes('upgrade-insecure-requests'), env.nodeEnv.toLowerCase() === 'production')
  })
})

describe('listening address', () => {
  it('defaults to this computer only', () => {
    assert.equal(env.host, process.env.HOST?.trim() || '127.0.0.1')
  })
})
