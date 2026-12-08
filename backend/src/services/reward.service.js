import { RewardBalance } from '../models/RewardBalance.js'
import { RewardTransaction } from '../models/RewardTransaction.js'
import { REWARD_KINDS, REWARD_REASONS, REWARD_RULES } from '../utils/rewardRules.js'
import { toCampusDateTime } from '../utils/sessionRules.js'
import { toPagination } from './publicProfile.js'
import { pairKey } from './sessionRequest.service.js'

// Amounts come only from REWARD_RULES. Nothing here accepts an amount from a request.

// Call before a transaction: creating the balance inside one could clash with another
export async function ensureBalances(userIds) {
  for (const user of userIds) {
    try {
      await RewardBalance.updateOne({ user }, { $setOnInsert: { user } }, { upsert: true })
    } catch (error) {
      if (error.code !== 11000) throw error // someone else just created it
    }
  }
}

// Writing to the balances first makes simultaneous awards to the same people take turns
export async function lockBalances(userIds, session) {
  for (const user of [...userIds].map(String).sort()) {
    await RewardBalance.updateOne({ user }, { $inc: { revision: 1 } }, { session })
  }
}

// Adds history entries and updates the balance, inside the caller's transaction
export async function award(userId, reason, request, now, session, overrides = {}) {
  const rule = REWARD_RULES[reason]
  const credits = overrides.credits ?? rule.credits
  const xp = overrides.xp ?? rule.xp
  const amounts = [
    [REWARD_KINDS.CREDIT, 'credits', credits],
    [REWARD_KINDS.XP, 'xp', xp],
  ]
  const awarded = { credits: 0, xp: 0 }

  for (const [kind, field, amount] of amounts) {
    if (amount <= 0) continue
    const balance = await RewardBalance.findOneAndUpdate(
      { user: userId },
      { $inc: { [field]: amount } },
      { returnDocument: 'after', session },
    )
    await RewardTransaction.create(
      [{
        user: userId,
        sessionRequest: request._id,
        pairKey: pairKey(request.requester, request.recipient),
        day: toCampusDateTime(now).date,
        kind,
        reason,
        amount,
        balanceAfter: balance[field],
      }],
      { session },
    )
    awarded[field] = amount
  }
  return awarded
}

// One-time account grant, written in the same transaction as profile completion.
export async function awardProfileSetup(userId, now, session) {
  const { credits, xp } = REWARD_RULES[REWARD_REASONS.PROFILE_SETUP]
  const balance = await RewardBalance.findOneAndUpdate(
    { user: userId },
    { $inc: { credits, xp } },
    { returnDocument: 'after', session },
  )
  const day = toCampusDateTime(now).date

  await RewardTransaction.create(
    [
      { user: userId, pairKey: `account:${userId}`, day, kind: REWARD_KINDS.CREDIT, reason: REWARD_REASONS.PROFILE_SETUP, amount: credits, balanceAfter: balance.credits },
      { user: userId, pairKey: `account:${userId}`, day, kind: REWARD_KINDS.XP, reason: REWARD_REASONS.PROFILE_SETUP, amount: xp, balanceAfter: balance.xp },
    ],
    { session, ordered: true },
  )

  return { credits, xp }
}

// How many different sessions this pair has already been rewarded for today
export async function rewardedSessionsToday(request, now, session) {
  const ids = await RewardTransaction.distinct('sessionRequest', {
    pairKey: pairKey(request.requester, request.recipient),
    day: toCampusDateTime(now).date,
    reason: REWARD_REASONS.SESSION,
  }).session(session)
  return ids.length
}

export async function getBalance(user) {
  const balance = await RewardBalance.findOne({ user: user._id }).lean()
  return { balance: { credits: balance?.credits ?? 0, xp: balance?.xp ?? 0 } }
}

export async function listTransactions(user, { page, limit }) {
  const filter = { user: user._id }
  const [entries, total] = await Promise.all([
    RewardTransaction.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('sessionRequest', 'publicId')
      .lean(),
    RewardTransaction.countDocuments(filter),
  ])

  return {
    results: entries.map((entry) => ({
      publicId: entry.publicId,
      kind: entry.kind,
      reason: entry.reason,
      amount: entry.amount,
      balanceAfter: entry.balanceAfter,
      sessionRequestId: entry.sessionRequest?.publicId ?? null,
      createdAt: entry.createdAt,
    })),
    pagination: toPagination({ page, limit }, total),
  }
}
