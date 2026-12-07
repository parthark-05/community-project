import { Router } from 'express'
import { createProfile, getProfile, updateProfile } from '../controllers/profile.controller.js'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// Applies to every route below, so none can be reached without it
router.use(requireAuth)

router.post('/', createProfile)
router.get('/', getProfile)
router.patch('/', updateProfile)

export default router
