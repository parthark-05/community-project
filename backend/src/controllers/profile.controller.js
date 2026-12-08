import mongoose from 'mongoose'
import { User } from '../models/User.js'
import { ensureBalances, lockBalances, awardProfileSetup } from '../services/reward.service.js'
import { validateProfile } from '../utils/profileValidation.js'

// The unique indexes that give each person one account (see models/User.js)
const ACCOUNT_KEYS = new Set(['publicId', 'collegeEmail', 'student'])

// True only when a save lost to another write. Every other error stays a server error.
function isSaveConflict(error) {
  // Replacing a list is saved only if the record's version is unchanged since it was read
  if (error instanceof mongoose.Error.VersionError) return true
  // A clash on one of the account indexes. Profile fields cannot cause this today.
  const keys = Object.keys(error?.keyPattern ?? {})
  return error?.code === 11000 && keys.length > 0 && keys.every((key) => ACCOUNT_KEYS.has(key))
}

// Saves the whole change or none of it. Returns false after answering 409.
async function saveProfile(res, user, options) {
  try {
    await user.save(options)
    return true
  } catch (error) {
    if (!isSaveConflict(error)) throw error
    // The error itself is not passed on: it names database records and fields
    res.status(409).json({
      code: 'PROFILE_CONFLICT',
      message: 'Your profile was changed by another request. Reload it and try again.',
    })
    return false
  }
}

// The signed-in user's own profile. Branch and admission year are read from the
// linked Student record rather than being copied onto the User.
async function toProfile(user) {
  await user.populate('student', 'branch admissionYear')

  return {
    publicId: user.publicId,
    collegeEmail: user.collegeEmail,
    isEmailVerified: user.isEmailVerified,
    profileCompleted: user.profileCompleted,
    name: user.name ?? '',
    bio: user.bio,
    skillsToTeach: user.skillsToTeach,
    skillsToLearn: user.skillsToLearn,
    availability: user.availability,
    branch: user.student?.branch ?? null,
    admissionYear: user.student?.admissionYear ?? null,
  }
}

function sendInvalid(res, errors) {
  res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Check the highlighted fields.', errors })
}

export async function getProfile(req, res) {
  res.json({ profile: await toProfile(req.user) })
}

export async function createProfile(req, res) {
  if (req.user.profileCompleted) {
    return res.status(409).json({ code: 'PROFILE_EXISTS', message: 'Profile already completed. Use PATCH to update it.' })
  }

  const { data, errors } = validateProfile(req.body, { requireComplete: true })
  if (errors.length) return sendInvalid(res, errors)

  const userId = req.user._id
  await ensureBalances([userId])
  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      const user = await User.findOne({ _id: userId, profileCompleted: false }).session(session)
      if (!user) return

      user.set({ ...data, profileCompleted: true })
      await user.save({ session })
      await lockBalances([userId], session)
      await awardProfileSetup(userId, new Date(), session)
      req.user = user
    })
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError) {
      return res.status(409).json({ code: 'PROFILE_CONFLICT', message: 'Your profile was changed by another request. Reload it and try again.' })
    }
    throw error
  } finally {
    await session.endSession()
  }

  if (!req.user.profileCompleted) {
    return res.status(409).json({ code: 'PROFILE_EXISTS', message: 'Profile already completed. Use PATCH to update it.' })
  }
  res.status(201).json({ profile: await toProfile(req.user) })
}

export async function updateProfile(req, res) {
  if (!req.user.profileCompleted) {
    return res.status(409).json({ code: 'PROFILE_NOT_COMPLETED', message: 'Create the profile with POST first.' })
  }

  const { data, errors } = validateProfile(req.body, { requireComplete: false })
  if (errors.length) return sendInvalid(res, errors)

  req.user.set(data)
  // Only changed fields are validated, so values saved under older rules do not block other edits
  if (!(await saveProfile(res, req.user, { validateModifiedOnly: true }))) return
  res.json({ profile: await toProfile(req.user) })
}
