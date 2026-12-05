// Reads email settings. Problems are described by setting NAME only, never by value.
const read = (name) => process.env[name]?.trim() ?? ''

export function readEmailConfig(nodeEnv) {
  const transport = read('EMAIL_TRANSPORT') || 'smtp'
  const problems = []

  if (transport === 'console') {
    if (nodeEnv !== 'development') problems.push('EMAIL_TRANSPORT=console is only allowed when NODE_ENV=development')
    return { transport, problems }
  }
  if (transport !== 'smtp') return { transport, problems: ['EMAIL_TRANSPORT must be smtp or console'] }

  for (const name of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM']) {
    if (!read(name)) problems.push(`${name} is not set`)
  }

  const port = Number(read('SMTP_PORT') || 587)
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('SMTP_PORT must be a port number')

  const secure = read('SMTP_SECURE') ? read('SMTP_SECURE') === 'true' : port === 465

  return {
    transport,
    problems,
    from: read('EMAIL_FROM'),
    smtp: {
      host: read('SMTP_HOST'),
      port,
      secure,
      requireTLS: !secure, // never send codes or the password over an unencrypted connection
      auth: { user: read('SMTP_USER'), pass: process.env.SMTP_PASS ?? '' },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    },
  }
}
