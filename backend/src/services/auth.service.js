import { Student } from '../models/Student.js'
import { User } from '../models/User.js'
import { OTP_PURPOSES } from '../utils/authRules.js'
import { checkEligibility, ELIGIBILITY } from './eligibility.service.js'
import { emailService } from './email.service.js'
import { consumeCode, issueCode } from './otp.service.js'

// Who may be sent a code. The answer is never revealed in a response.
async function mayReceiveCode(purpose, email) {
  if (purpose === OTP_PURPOSES.REGISTER) return (await checkEligibility(email)) === ELIGIBILITY.ELIGIBLE
  return Boolean(await User.exists({ collegeEmail: email, isEmailVerified: true }))
}

export async function requestCode(purpose, email) {
  const deliverable = await mayReceiveCode(purpose, email)
  const result = await issueCode(purpose, email, { deliverable })

  // Not awaited: waiting for the mail server would make eligible emails visibly slower
  if (result.allowed && result.code) void emailService.sendCode(email, result.code)

  return result
}

// Creates the account only after the code has been proved. Returns null on any failure.
export async function completeRegistration(email, code) {
  if (!(await consumeCode(OTP_PURPOSES.REGISTER, email, code))) return null
  if ((await checkEligibility(email)) !== ELIGIBILITY.ELIGIBLE) return null

  const student = await Student.exists({ collegeEmail: email })
  if (!student) return null

  try {
    return await User.create({ student: student._id, collegeEmail: email, isEmailVerified: true })
  } catch (error) {
    // The unique indexes stopped a second account being created at the same moment
    if (error.code === 11000) return null
    throw error
  }
}

export async function completeLogin(email, code) {
  if (!(await consumeCode(OTP_PURPOSES.LOGIN, email, code))) return null
  return User.findOne({ collegeEmail: email, isEmailVerified: true })
}
