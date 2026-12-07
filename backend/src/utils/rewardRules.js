// Recognition credits and experience points (XP). Neither has any money value.
export const REWARD_KINDS = Object.freeze({ CREDIT: 'CREDIT', XP: 'XP' })
export const REWARD_REASONS = Object.freeze({ SESSION: 'SESSION_COMPLETED', FEEDBACK: 'FEEDBACK_SUBMITTED' })

export const REWARD_RULES = Object.freeze({
  [REWARD_REASONS.SESSION]: { credits: 10, xp: 50 }, // for each participant
  [REWARD_REASONS.FEEDBACK]: { credits: 0, xp: 10 }, // for the person who wrote it
  // Stops two students earning again and again by repeating short sessions
  maxRewardedSessionsPerPairPerDay: 1,
})

export const FEEDBACK_RULES = Object.freeze({
  rating: { min: 1, max: 5 },
  commentMax: 500,
  windowMs: 7 * 24 * 60 * 60 * 1000, // time allowed after completion
  minRatingsForPublicAverage: 3,
})
