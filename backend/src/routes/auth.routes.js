import { Router } from 'express'
import {
  getMe,
  postCheckEligibility,
  postLoginRequest,
  postLoginVerify,
  postLogout,
  postRegisterRequest,
  postRegisterVerify,
} from '../controllers/auth.controller.js'
import { eligibilityLimiter, otpRequestLimiter, otpVerifyLimiter } from '../middleware/rateLimiters.js'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// Responses about sign-in must never be cached
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

router.post('/check-eligibility', eligibilityLimiter, postCheckEligibility)

router.post('/register/request-otp', otpRequestLimiter, postRegisterRequest)
router.post('/register/verify-otp', otpVerifyLimiter, postRegisterVerify)
router.post('/login/request-otp', otpRequestLimiter, postLoginRequest)
router.post('/login/verify-otp', otpVerifyLimiter, postLoginVerify)

router.get('/me', requireAuth, getMe)
router.post('/logout', postLogout)

export default router
