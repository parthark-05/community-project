// The backend's sign-in endpoints (see backend/src/routes/auth.routes.js).
// Sign-in is passwordless: a 6-digit code is emailed, and a successful check sets an
// HttpOnly cookie. This file never sees or stores that cookie.
import { apiRequest, ApiError } from './api.js'

const post = (path, body) => apiRequest(path, { method: 'POST', body })

// Answers are the same whether or not the email can register, so it only tells you
// whether the address is well formed (400 INVALID_EMAIL otherwise)
export const checkEligibility = (collegeEmail) => post('/auth/check-eligibility', { collegeEmail })

// Both resolve with { expiresInSeconds, resendAfterSeconds }. They answer 200 even when no
// code is sent, so callers must not say that a code was definitely sent.
export const requestRegistrationCode = (collegeEmail) => post('/auth/register/request-otp', { collegeEmail })
export const requestLoginCode = (collegeEmail) => post('/auth/login/request-otp', { collegeEmail })

// Both resolve with the signed-in user: { publicId, collegeEmail, profileCompleted }
export const verifyRegistrationCode = async (collegeEmail, otp) =>
  (await post('/auth/register/verify-otp', { collegeEmail, otp })).user
export const verifyLoginCode = async (collegeEmail, otp) =>
  (await post('/auth/login/verify-otp', { collegeEmail, otp })).user

export const logout = () => post('/auth/logout')

// The signed-in user, or null when there is no valid session (401 is expected, not an error)
async function getCurrentUser() {
  try {
    return (await apiRequest('/auth/me')).user
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

// Calls made while another is still running share it. React StrictMode starts effects twice
// in development, and this keeps that to a single request.
let restoring = null
export function restoreSession() {
  restoring ??= getCurrentUser().finally(() => {
    restoring = null
  })
  return restoring
}
