import nodemailer from 'nodemailer'
import { env } from '../config/env.js'
import { OTP_RULES } from '../utils/authRules.js'

const config = env.email
let transporter = null

if (config.problems.length === 0) {
  transporter = nodemailer.createTransport(config.transport === 'console' ? { jsonTransport: true } : config.smtp)
}

// Error messages from mail servers can contain addresses, so only short codes are printed
function logFailure(action, error) {
  const code = /^\w{1,30}$/.test(error?.code) ? error.code : 'UNKNOWN'
  const status = Number.isInteger(error?.responseCode) ? `, SMTP ${error.responseCode}` : ''
  console.error(`Email ${action} failed (${code}${status}). Check the SMTP settings.`)
}

const maskEmail = (email) => `${email[0]}***${email.slice(email.indexOf('@'))}`

export const emailService = {
  isConfigured: () => transporter !== null,

  // Called once at startup to report problems early
  async reportStatus() {
    if (!transporter) {
      console.warn(`Email is NOT configured, so sign-in codes cannot be sent: ${config.problems.join('; ')}.`)
    } else if (config.transport === 'console') {
      console.warn('DEVELOPMENT email mode: sign-in codes are printed here instead of being emailed.')
    } else {
      try {
        await transporter.verify()
        console.log('Email server connection verified.')
      } catch (error) {
        logFailure('server check', error)
      }
    }
  },

  // Never throws: a delivery problem must not change what the caller of the API sees
  async sendCode(to, code) {
    try {
      const minutes = OTP_RULES.lifetimeMs / 60000
      await transporter.sendMail({
        from: config.from || 'KalaSetu <no-reply@localhost>',
        to,
        subject: 'Your KalaSetu sign-in code',
        text: `Your KalaSetu code is ${code}.\n\nIt expires in ${minutes} minutes. If you did not ask for it, you can ignore this email.`,
      })
      if (config.transport === 'console') console.log(`[development email] to ${maskEmail(to)} - code: ${code}`)
    } catch (error) {
      logFailure('delivery', error)
    }
  },
}
