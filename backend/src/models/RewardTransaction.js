import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { REWARD_KINDS, REWARD_REASONS } from '../utils/rewardRules.js'

const ref = (model) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true, immutable: true })
const fixed = (type, extra = {}) => ({ type, required: true, immutable: true, ...extra })

// The permanent history of every award. Entries are only ever added.
const rewardTransactionSchema = new mongoose.Schema(
  {
    publicId: fixed(String, { unique: true, default: () => randomUUID() }),
    user: ref('User'),
    sessionRequest: { ...ref('SessionRequest'), required: false },
    pairKey: fixed(String), // the two participants, for the daily limit
    day: fixed(String), // campus date, YYYY-MM-DD
    kind: fixed(String, { enum: Object.values(REWARD_KINDS) }),
    reason: fixed(String, { enum: Object.values(REWARD_REASONS) }),
    amount: fixed(Number, { min: 1 }),
    balanceAfter: fixed(Number),
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

// The database itself refuses a second award for the same thing
rewardTransactionSchema.index({ user: 1, sessionRequest: 1, kind: 1, reason: 1 }, { unique: true })
rewardTransactionSchema.index({ user: 1, createdAt: -1 })
rewardTransactionSchema.index({ pairKey: 1, day: 1, reason: 1 })

export const RewardTransaction = mongoose.model('RewardTransaction', rewardTransactionSchema)
