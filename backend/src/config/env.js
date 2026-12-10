import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readEmailConfig } from './email.js'

// Reads settings from environment variables and stops early if one is missing.
function required(name) {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Check backend/.env (see .env.example).`)
  }
  return value
}

const port = Number(process.env.PORT || 5000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a whole number between 1 and 65535.')
}

// Address to listen on. 127.0.0.1 means only this computer can reach the server (right for
// development). A hosting platform needs 0.0.0.0, so set HOST=0.0.0.0 there.
const host = process.env.HOST?.trim() || '127.0.0.1'

const nodeEnv = process.env.NODE_ENV?.trim() ?? ''

// The built frontend (frontend/dist). When it exists, and the app runs in production or
// SERVE_FRONTEND=true, the backend serves it, so the whole site is one address.
const frontendDist = path.resolve(process.env.FRONTEND_DIST?.trim() || fileURLToPath(new URL('../../../frontend/dist', import.meta.url)))
const serveFrontendRequested = nodeEnv.toLowerCase() === 'production' || process.env.SERVE_FRONTEND?.trim() === 'true'
const devAuthRequested = process.env.ENABLE_DEV_AUTH?.trim() === 'true'

// Refuse to start at all if someone tries to switch the development login on in production
if (devAuthRequested && nodeEnv.toLowerCase() === 'production') {
  throw new Error('ENABLE_DEV_AUTH must not be true when NODE_ENV is production.')
}

// Number of trusted proxies in front of the app. 0 (the default) suits local development.
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0)
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
  throw new Error('TRUST_PROXY_HOPS must be a whole number from 0 to 5.')
}

// The address people use to open the site. On Render, RENDER_EXTERNAL_URL is exactly that, so
// CLIENT_ORIGIN can be left out there. An explicit CLIENT_ORIGIN always wins (for example once
// a custom domain is added).
const clientOrigin = process.env.CLIENT_ORIGIN?.trim()
  ? required('CLIENT_ORIGIN')
  : (process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/+$/, '') || required('CLIENT_ORIGIN'))

const otpSecret = required('OTP_SECRET')
if (otpSecret.length < 32) {
  throw new Error('OTP_SECRET must be at least 32 characters of random text.')
}

export const env = {
  otpSecret,
  email: readEmailConfig(nodeEnv),
  // Only explicit local development may send the session cookie over plain HTTP
  secureCookies: nodeEnv !== 'development',
  host,
  port,
  frontendDist,
  serveFrontend: serveFrontendRequested && existsSync(path.join(frontendDist, 'index.html')),
  trustProxyHops,
  nodeEnv,
  // Needs BOTH settings. A missing or misspelled NODE_ENV leaves it switched off.
  devAuthEnabled: nodeEnv === 'development' && devAuthRequested,
  mongodbUri: required('MONGODB_URI'),
  clientOrigin,
  // Optional, comma-separated. Leave empty to use the system's DNS servers.
  dnsServers: (process.env.DNS_SERVERS ?? '')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean),
}
