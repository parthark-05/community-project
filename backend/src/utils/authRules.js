const SECOND = 1000
const MINUTE = 60 * SECOND

export const OTP_PURPOSES = Object.freeze({ REGISTER: 'register', LOGIN: 'login' })

export const OTP_RULES = Object.freeze({
  digits: 6,
  lifetimeMs: 5 * MINUTE,
  resendCooldownMs: 60 * SECOND, // minimum gap between two codes
  maxSendsPerWindow: 5,
  sendWindowMs: 60 * MINUTE,
  maxAttempts: 5, // guesses allowed per code
})

export const SESSION_IDLE_MS = 7 * 24 * 60 * MINUTE // ends after 7 days without activity
