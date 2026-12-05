import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { checkOrigin } from './middleware/checkOrigin.js'
import { errorHandler, notFound } from './middleware/errorHandlers.js'
import authRoutes from './routes/auth.routes.js'
import discoveryRoutes from './routes/discovery.routes.js'
import healthRoutes from './routes/health.routes.js'
import profileRoutes from './routes/profile.routes.js'
import { feedbackRoutes, rewardRoutes } from './routes/recognition.routes.js'
import sessionRequestRoutes from './routes/sessionRequest.routes.js'

const app = express()

// Needed behind a hosting proxy so rate limits see each visitor's own address (see README)
if (env.trustProxyHops > 0) app.set('trust proxy', env.trustProxyHops)

app.use(helmet()) // adds security headers
// Lets only our frontend call this API, including the session cookie
app.use(cors({ origin: env.clientOrigin, credentials: true }))
app.use(checkOrigin) // refuses changes started by other websites
app.use(express.json({ limit: '100kb' })) // reads JSON request bodies
app.use(cookieParser()) // reads cookies

app.use('/api/health', healthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/discovery', discoveryRoutes)
app.use('/api/sessions', sessionRequestRoutes) // learning-session requests
app.use('/api/rewards', rewardRoutes) // credits and XP
app.use('/api/feedback', feedbackRoutes) // received feedback and ratings

// These must stay after all routes
app.use(notFound)
app.use(errorHandler)

export default app
