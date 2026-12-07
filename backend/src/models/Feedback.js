import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { FEEDBACK_RULES } from '../utils/rewardRules.js'

const ref = (model) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true, immutable: true })

const feedbackSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true, unique: true, immutable: true, default: () => randomUUID() },
    sessionRequest: ref('SessionRequest'),
    author: ref('User'),
    recipient: ref('User'),
    rating: {
      type: Number,
      required: true,
      immutable: true,
      min: FEEDBACK_RULES.rating.min,
      max: FEEDBACK_RULES.rating.max,
      validate: Number.isInteger,
    },
    comment: { type: String, trim: true, immutable: true, maxlength: FEEDBACK_RULES.commentMax, default: '' },
    // Hidden from the recipient until this moment (see docs/PHASE3_DESIGN.md)
    visibleAt: { type: Date, required: true },
  },
  { timestamps: true },
)

feedbackSchema.index({ sessionRequest: 1, author: 1 }, { unique: true }) // once per participant
feedbackSchema.index({ recipient: 1, visibleAt: -1 })

export const Feedback = mongoose.model('Feedback', feedbackSchema)
