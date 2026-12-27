import { getChat, sendChat, unreadChat } from '../controllers/chat.controller.js'
import { Router } from 'express'
import {
  getFeedback,
  getVerificationState,
  postEnd,
  postFeedback,
} from '../controllers/attendance.controller.js'
import { changeRequest, getList, postRequest } from '../controllers/sessionRequest.controller.js'
import { sessionActionLimiter, sessionCreateLimiter } from '../middleware/rateLimiters.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireCompletedProfile } from '../middleware/requireCompletedProfile.js'

const router = Router()

// Applies to every route below
router.use(requireAuth, requireCompletedProfile)
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store') // personal data must not be cached
  next()
})

router.post('/requests', sessionCreateLimiter, postRequest)
router.get('/requests/incoming', getList('incoming'))
router.get('/requests/outgoing', getList('outgoing'))

router.post('/requests/:requestId/accept', changeRequest('accept'))
router.post('/requests/:requestId/decline', changeRequest('decline'))
router.post('/requests/:requestId/cancel', changeRequest('cancel'))

// Location-based session end and feedback
router.get('/requests/:requestId/verification', getVerificationState)
router.post('/requests/:requestId/end', sessionActionLimiter, postEnd)
router.post('/requests/:requestId/feedback', sessionActionLimiter, postFeedback)
router.get('/requests/:requestId/feedback', getFeedback)

router.get('/chat/unread', unreadChat)
router.get('/requests/:requestId/chat', getChat)
router.post('/requests/:requestId/chat', sendChat)

router.get('/upcoming', getList('upcoming'))
router.get('/pending', getList('pending'))
router.get('/past', getList('past'))

export default router
