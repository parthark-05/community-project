import { Router } from 'express'
import { getPublicRating, listReceived } from '../services/feedback.service.js'
import { getBalance, listTransactions } from '../services/reward.service.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireCompletedProfile } from '../middleware/requireCompletedProfile.js'
import { recognitionReadLimiter } from '../middleware/rateLimiters.js'
import { validatePagingQuery } from '../utils/discoveryValidation.js'
import { sendInvalid, sendResult } from '../utils/respond.js'

// Read-only views of credits, XP and ratings. Nothing here can change a balance.
function protectedRouter() {
  const router = Router()
  router.use(requireAuth, requireCompletedProfile, recognitionReadLimiter)
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  return router
}

const paged = (service) => async (req, res) => {
  const { values, errors } = validatePagingQuery(req.query)
  if (errors.length) return sendInvalid(res, 'Check the query parameters.', errors)
  res.json(await service(req.user, values))
}

export const rewardRoutes = protectedRouter()
rewardRoutes.get('/balance', async (req, res) => res.json(await getBalance(req.user)))
rewardRoutes.get('/transactions', paged(listTransactions))

export const feedbackRoutes = protectedRouter()
feedbackRoutes.get('/received', paged(listReceived))
feedbackRoutes.get('/students/:publicId/rating', async (req, res) =>
  sendResult(res, await getPublicRating(req.user, req.params.publicId)),
)
