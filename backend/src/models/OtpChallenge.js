import mongoose from 'mongoose'

// The state of one email's one-time code. Neither the email address nor the code is
// stored: only keyed hashes. A record also exists for emails that are NOT eligible, so
// that resend limits behave the same for everyone.
const otpChallengeSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // hash of purpose + email
  codeHash: { type: String, default: null }, // null = no usable code
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
  sendCount: { type: Number, required: true },
  windowStartedAt: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
})

// MongoDB deletes records automatically once purgeAt has passed
otpChallengeSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 })

export const OtpChallenge = mongoose.model('OtpChallenge', otpChallengeSchema)
