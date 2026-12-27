import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import path from 'node:path'
import { env } from './config/env.js'
import { checkOrigin } from './middleware/checkOrigin.js'
import { errorHandler, notFound } from './middleware/errorHandlers.js'
import authRoutes from './routes/auth.routes.js'
import complaintRoutes from './routes/complaint.routes.js'
import discoveryRoutes from './routes/discovery.routes.js'
import healthRoutes from './routes/health.routes.js'
import profileRoutes from './routes/profile.routes.js'
import { feedbackRoutes, rewardRoutes } from './routes/recognition.routes.js'
import sessionRequestRoutes from './routes/sessionRequest.routes.js'

const app = express()

// Needed behind a hosting proxy so rate limits see each visitor's own address (see README)
if (env.trustProxyHops > 0) app.set('trust proxy', env.trustProxyHops)

// Security headers. The page may load only what the frontend really uses: Google Fonts and
// the CARTO map (tiles, style, icons, and a blob worker that MapLibre starts).
const CARTO = 'https://*.cartocdn.com'
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:', 'blob:', CARTO],
      'connect-src': ["'self'", CARTO],
      'worker-src': ["'self'", 'blob:'],
      'child-src': ["'self'", 'blob:'],
      // Only meaningful (and safe) when the site is on HTTPS, not on http://localhost
      'upgrade-insecure-requests': env.nodeEnv.toLowerCase() === 'production' ? [] : null,
    },
  },
}))
// Lets only our frontend call this API, including the session cookie
app.use(cors({ origin: env.clientOrigin, credentials: true }))
app.use(checkOrigin) // refuses changes started by other websites
app.use(express.json({ limit: '100kb' })) // reads JSON request bodies
app.use(cookieParser()) // reads cookies

app.use('/api/health', healthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/complaints', complaintRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/discovery', discoveryRoutes)
app.use('/api/sessions', sessionRequestRoutes) // learning-session requests
app.use('/api/rewards', rewardRoutes) // credits and XP
app.use('/api/feedback', feedbackRoutes) // received feedback and ratings

// The built frontend, after the API routes so that /api/* is never answered with a web page
if (env.serveFrontend) {
  const indexHtml = path.join(env.frontendDist, 'index.html')
  // Built files have a hash in their name, so they can be cached for a year. index.html must not be.
  app.use(express.static(env.frontendDist, {
    index: false,
    setHeaders: (res, file) => res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'),
  }))
  // Page addresses such as /dashboard are handled by the frontend itself. Missing files
  // (anything with an extension) and every non-GET request still fall through to the 404.
  app.use((req, res, next) => {
    const readOnly = req.method === 'GET' || req.method === 'HEAD'
    if (!readOnly || req.path === '/api' || req.path.startsWith('/api/') || path.extname(req.path)) return next()
    res.sendFile(indexHtml, { headers: { 'Cache-Control': 'no-cache' } }, (error) => error && next(error))
  })
}

// These must stay after all routes
app.use(notFound)
app.use(errorHandler)

export default app
