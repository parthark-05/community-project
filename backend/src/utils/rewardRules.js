// Recognition credits and experience points (XP). Neither has any money value.
export const REWARD_KINDS = Object.freeze({ CREDIT: 'CREDIT', XP: 'XP' })
export const REWARD_REASONS = Object.freeze({
  SESSION: 'SESSION_COMPLETED',
  FEEDBACK: 'FEEDBACK_SUBMITTED',
  PROFILE_SETUP: 'PROFILE_SETUP',
  CREDIT_GIFT_SENT: 'CREDIT_GIFT_SENT',
  CREDIT_GIFT_RECEIVED: 'CREDIT_GIFT_RECEIVED',
})

export const REWARD_RULES = Object.freeze({
  // Session credits are peer-awarded separately through feedback.
  [REWARD_REASONS.SESSION]: { credits: 0, xp: 50 },
  [REWARD_REASONS.FEEDBACK]: { credits: 0, xp: 0 },
  [REWARD_REASONS.PROFILE_SETUP]: { credits: 10, xp: 15 },
  [REWARD_REASONS.CREDIT_GIFT_SENT]: { credits: 0, xp: 0 },
  [REWARD_REASONS.CREDIT_GIFT_RECEIVED]: { credits: 0, xp: 0 },
})

export const CREDIT_RULES = Object.freeze({ maxPerSession: 10 })

export const FEEDBACK_RULES = Object.freeze({
  rating: { min: 1, max: 5 },
  commentMax: 500,
  windowMs: 7 * 24 * 60 * 60 * 1000, // time allowed after completion
  minRatingsForPublicAverage: 3,
})
