// Must be imported BEFORE anything from src/, because src/config/env.js reads the
// environment as soon as it is loaded.
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const envFile = fileURLToPath(new URL('../../.env', import.meta.url))
// Read only: used for MONGODB_URI and DNS_SERVERS. Variables already set take priority.
if (existsSync(envFile)) process.loadEnvFile(envFile)

const mongodbUri = process.env.TEST_MONGODB_URI?.trim() || process.env.MONGODB_URI?.trim()
if (!mongodbUri) {
  throw new Error('Tests need TEST_MONGODB_URI or MONGODB_URI (in the environment or backend/.env).')
}

// Everything else is fixed here, so your own settings and secrets are never used in tests
Object.assign(process.env, {
  MONGODB_URI: mongodbUri,
  NODE_ENV: 'development',
  ENABLE_DEV_AUTH: 'false',
  OTP_SECRET: randomBytes(48).toString('base64url'),
  EMAIL_TRANSPORT: 'console', // and sendCode is replaced, so nothing is ever sent
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASS: '',
  EMAIL_FROM: '',
  CLIENT_ORIGIN: 'http://localhost:5173',
  TRUST_PROXY_HOPS: '0',
  PORT: '5000',
})
