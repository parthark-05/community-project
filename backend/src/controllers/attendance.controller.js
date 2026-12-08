import { endSession, getVerification } from '../services/attendance.service.js'
import { getSessionFeedback, submitFeedback } from '../services/feedback.service.js'
import { validateFeedback, validateLocation } from '../utils/attendanceValidation.js'
import { sendInvalid, sendResult } from '../utils/respond.js'

const withInput = (validate, service, successStatus) => async (req, res) => {
  const { data, errors } = validate(req.body)
  if (errors.length) return sendInvalid(res, 'Check the highlighted fields.', errors)
  sendResult(res, await service(req.user, req.params.requestId, data), successStatus)
}

const read = (service) => async (req, res) => sendResult(res, await service(req.user, req.params.requestId))

export const getVerificationState = read(getVerification)
export const postEnd = withInput(validateLocation, endSession)
export const postFeedback = withInput(validateFeedback, submitFeedback, 201)
export const getFeedback = read(getSessionFeedback)
