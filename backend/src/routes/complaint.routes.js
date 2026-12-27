import { Router } from 'express'
import { listMyComplaints, submitComplaint } from '../controllers/complaint.controller.js'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()
router.use(requireAuth)
router.get('/mine', listMyComplaints)
router.post('/', submitComplaint)
export default router
