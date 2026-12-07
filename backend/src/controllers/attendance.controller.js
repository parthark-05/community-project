import { checkIn, checkOut, getVerification } from '../services/attendance.service.js'
import { completeSession } from '../services/completion.service.js'
import { getSessionFeedback, submitFeedback } from '../services/feedback.service.js'
import { issueSessionCode, verifySessionCode } from '../services/sessionCode.service.js'
import { validateCode, validateEmptyBody, validateFeedback, validateLocation } from '../utils/attendanceValidation.js'
import { sendInvalid, sendResult } from '../utils/respond.js'

// Actions that take no input. Rejecting fields makes clear that nothing sent is trusted.
const withoutInput = (service, successStatus) => async (req, res) => {
  const errors = validateEmptyBody(req.body)
  if (errors.length) return sendInvalid(res, 'This action takes no input.', errors)
  sendResult(res, await service(req.user, req.params.requestId), successStatus)
}

const withInput = (validate, service, successStatus) => async (req, res) => {
  const { data, errors } = validate(req.body)
  if (errors.length) return sendInvalid(res, 'Check the highlighted fields.', errors)
  sendResult(res, await service(req.user, req.params.requestId, data), successStatus)
}

const read = (service) => async (req, res) => sendResult(res, await service(req.user, req.params.requestId))

export const getVerificationState = read(getVerification)
export const postCode = withoutInput(issueSessionCode, 201)
export const postCodeVerify = withInput(validateCode, (user, id, { code }) => verifySessionCode(user, id, code))
export const postCheckIn = withInput(validateLocation, checkIn)
export const postCheckOut = withInput(validateLocation, checkOut)
export const postComplete = withoutInput(completeSession)
export const postFeedback = withInput(validateFeedback, submitFeedback, 201)
export const getFeedback = read(getSessionFeedback)
