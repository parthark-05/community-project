import { Router } from 'express'
import {
  getFeedback,
  getVerificationState,
  postCheckIn,
  postCheckOut,
  postCode,
  postCodeVerify,
  postComplete,
  postFeedback,
} from '../controllers/attendance.controller.js'
import { changeRequest, getList, postRequest } from '../controllers/sessionRequest.controller.js'
import { sessionActionLimiter, sessionCodeLimiter, sessionCreateLimiter } from '../middleware/rateLimiters.js'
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

// Meeting verification, completion and feedback
router.get('/requests/:requestId/verification', getVerificationState)
router.post('/requests/:requestId/code', sessionCodeLimiter, postCode)
router.post('/requests/:requestId/code/verify', sessionCodeLimiter, postCodeVerify)
router.post('/requests/:requestId/check-in', sessionActionLimiter, postCheckIn)
router.post('/requests/:requestId/check-out', sessionActionLimiter, postCheckOut)
router.post('/requests/:requestId/complete', sessionActionLimiter, postComplete)
router.post('/requests/:requestId/feedback', sessionActionLimiter, postFeedback)
router.get('/requests/:requestId/feedback', getFeedback)

router.get('/upcoming', getList('upcoming'))
router.get('/pending', getList('pending'))
router.get('/past', getList('past'))

export default router
