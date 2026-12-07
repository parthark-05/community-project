import { Router } from 'express'
import { getDiscovery, getRecommendations } from '../controllers/discovery.controller.js'
import { discoveryIpLimiter, discoveryUserLimiter } from '../middleware/rateLimiters.js'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// Applies to every route below, in this order, so none can be reached without them
router.use(discoveryIpLimiter, requireAuth, discoveryUserLimiter)

router.get('/', getDiscovery)
router.get('/recommendations', getRecommendations)

export default router
