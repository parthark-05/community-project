import mongoose from 'mongoose'

// Running totals. Only reward.service.js changes them, always in the same transaction
// as the matching history entry.
const rewardBalanceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    credits: { type: Number, default: 0, min: 0 },
    xp: { type: Number, default: 0, min: 0 },
    revision: { type: Number, default: 0 }, // bumped to serialise simultaneous awards
  },
  { timestamps: true },
)

export const RewardBalance = mongoose.model('RewardBalance', rewardBalanceSchema)
