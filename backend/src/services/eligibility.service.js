import { Student } from '../models/Student.js'
import { User } from '../models/User.js'
import { isCollegeEmail, normalizeEmail } from '../utils/collegeEmail.js'

export const ELIGIBILITY = Object.freeze({
  INVALID_EMAIL: 'INVALID_EMAIL',
  STUDENT_NOT_FOUND: 'STUDENT_NOT_FOUND',
  ALREADY_REGISTERED: 'ALREADY_REGISTERED',
  ELIGIBLE: 'ELIGIBLE',
})

// Decides whether an email may register. Only the outcome is returned, never any record.
export async function checkEligibility(input) {
  // Only plain text is accepted, so objects can never reach a database query
  if (typeof input !== 'string' || !isCollegeEmail(input)) return ELIGIBILITY.INVALID_EMAIL

  const collegeEmail = normalizeEmail(input)

  const student = await Student.exists({ collegeEmail })
  if (!student) return ELIGIBILITY.STUDENT_NOT_FOUND

  const user = await User.exists({ $or: [{ collegeEmail }, { student: student._id }] })
  if (user) return ELIGIBILITY.ALREADY_REGISTERED

  return ELIGIBILITY.ELIGIBLE
}
