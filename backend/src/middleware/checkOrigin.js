import { env } from '../config/env.js'

const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS'])

// Extra protection for cookie sign-in: browsers say which site started a request, so
// changes started by any site other than our frontend are refused. Tools such as
// PowerShell send no Origin header and are unaffected.
export function checkOrigin(req, res, next) {
  const origin = req.get('Origin')
  if (!READ_ONLY.has(req.method) && origin && origin !== env.clientOrigin) {
    return res.status(403).json({ code: 'ORIGIN_NOT_ALLOWED', message: 'Request not allowed from this site.' })
  }
  next()
}
