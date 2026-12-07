export function notFound(req, res) {
  res.status(404).json({ error: 'Route not found' })
}

// Allows only short identifiers such as "MongoServerError" or "ECONNRESET"
function safeLabel(value) {
  if (value === undefined || value === null) return undefined
  return /^\w{1,50}$/.test(String(value)) ? String(value) : undefined
}

// Describes an unexpected error without anything that could hold personal data.
// The message, request body, headers, query string and extra error fields are never logged,
// because database and email errors often repeat the values that caused them.
function describeSafely(error, req) {
  const name = safeLabel(error?.name) ?? 'UnknownError'
  const code = safeLabel(error?.codeName ?? error?.code)
  // The route pattern from the code (for example /check-eligibility), not the address that was typed
  const route = req.route?.path ?? 'unmatched route'

  // Keep only the "at file:line" part of the stack, after removing the message from it
  const stack = typeof error?.stack === 'string' ? error.stack : ''
  const frames = stack
    .replace(String(error?.message ?? ''), '')
    .split('\n')
    .filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line))
    .slice(0, 8)

  return [`Unexpected error: ${name}${code ? ` (${code})` : ''} on ${req.method} ${route}`, ...frames].join('\n')
}

// Express recognises an error handler by its four parameters
export function errorHandler(error, req, res, next) {
  const status = error?.status >= 400 && error.status < 500 ? error.status : 500
  if (status === 500) console.error(describeSafely(error, req))

  // If a reply was already partly sent, just close the connection. Passing the error
  // on to Express's built-in handler would print it in full.
  if (res.headersSent) return res.destroy()

  // Internal error details are not sent to the person calling the API
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Invalid request' })
}
