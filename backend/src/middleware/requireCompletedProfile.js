import { isProfileComplete } from '../services/publicProfile.js'

// Use after requireAuth, for features open only to verified students with complete profiles
export function requireCompletedProfile(req, res, next) {
  if (!req.user.isEmailVerified) {
    return res.status(403).json({ code: 'EMAIL_NOT_VERIFIED', message: 'Verify your college email first.' })
  }
  if (!isProfileComplete(req.user)) {
    return res.status(403).json({ code: 'PROFILE_NOT_COMPLETED', message: 'Complete your profile first.' })
  }
  next()
}
