import mongoose from 'mongoose'
import { RewardTransaction } from '../models/RewardTransaction.js'
import { User } from '../models/User.js'
import { REWARD_KINDS, REWARD_REASONS } from '../utils/rewardRules.js'
import { awardProfileSetup, ensureBalances, lockBalances } from './reward.service.js'

// For accounts whose profile was completed without the one-time Welcome Credits and XP,
// for example accounts created by a seed script or before rewards existed.
// The amounts come from REWARD_RULES through awardProfileSetup, the same code that runs when
// a profile is created, so history and balances stay consistent. The database's unique index
// on rewards means an account can never be granted twice.

export async function findMissingWelcomeGrants({ emails } = {}) {
  const granted = await RewardTransaction.distinct('user', { kind: REWARD_KINDS.CREDIT, reason: REWARD_REASONS.PROFILE_SETUP })
  const filter = { profileCompleted: true, _id: { $nin: granted } }
  if (emails?.length) filter.collegeEmail = { $in: emails.map((email) => email.trim().toLowerCase()) }
  return User.find(filter).select('collegeEmail').sort({ createdAt: 1, _id: 1 }).lean()
}

// Without apply: only reports who would be granted. Nothing is written.
export async function grantMissingWelcomeRewards({ emails, apply = false } = {}) {
  const missing = await findMissingWelcomeGrants({ emails })
  const result = { dryRun: !apply, candidates: missing.map((user) => user.collegeEmail), granted: 0, skipped: 0 }
  if (!apply) return result

  for (const user of missing) {
    await ensureBalances([user._id])
    try {
      // The balance and its history entries change together or not at all
      await mongoose.connection.transaction(async (session) => {
        await lockBalances([user._id], session)
        await awardProfileSetup(user._id, new Date(), session)
      })
      result.granted += 1
    } catch (error) {
      if (error.code !== 11000) throw error // already granted by someone else a moment ago
      result.skipped += 1
    }
  }
  return result
}
